import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  MessageSquare,
  User,
  Bot,
  ExternalLink,
  CheckCircle,
  XCircle,
  LogOut,
  Loader2,
  Lock,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// API Service
class ApiService {
  static BASE_URL = "http://localhost:3001";

  static getSessionId() {
    return localStorage.getItem("salesforce_session_id");
  }

  static setSessionId(sessionId) {
    if (sessionId) {
      localStorage.setItem("salesforce_session_id", sessionId);
    } else {
      localStorage.removeItem("salesforce_session_id");
    }
  }

  static getHeaders() {
    const sessionId = this.getSessionId();
    return {
      "Content-Type": "application/json",
      ...(sessionId && { "x-session-id": sessionId }),
    };
  }

  static async checkAuthStatus() {
    try {
      const sessionId = this.getSessionId();
      if (!sessionId) return { authenticated: false };

      const response = await fetch(`${this.BASE_URL}/auth/status`, {
        headers: this.getHeaders(),
      });
      return await response.json();
    } catch (error) {
      console.error("Auth status check failed:", error);
      return { authenticated: false };
    }
  }

  static async getLoginUrl() {
    try {
      const response = await fetch(`${this.BASE_URL}/auth/login`);
      const data = await response.json();

      // Store the session ID for tracking
      if (data.sessionId) {
        this.setSessionId(data.sessionId);
      }

      return data;
    } catch (error) {
      console.error("Get login URL failed:", error);
      throw error;
    }
  }

  static async sendMessage(message) {
    try {
      const response = await fetch(`${this.BASE_URL}/chat`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ message }),
      });
      return await response.json();
    } catch (error) {
      console.error("Send message failed:", error);
      throw error;
    }
  }

  static async signOut() {
    try {
      const response = await fetch(`${this.BASE_URL}/auth/signout`, {
        method: "POST",
        headers: this.getHeaders(),
      });
      const result = await response.json();

      // Clear session ID regardless of response
      this.setSessionId(null);

      return result;
    } catch (error) {
      console.error("Sign out failed:", error);
      // Clear session ID even on error
      this.setSessionId(null);
      throw error;
    }
  }
}

const ChatBot = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionId, setSessionId] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    checkAuthenticationStatus();

    // Check for auth callback parameters
    const urlParams = new URLSearchParams(window.location.search);
    const authResult = urlParams.get("auth");
    const sessionIdFromUrl = urlParams.get("sessionId");

    if (authResult === "success" && sessionIdFromUrl) {
      ApiService.setSessionId(sessionIdFromUrl);
      setSessionId(sessionIdFromUrl);
      setIsAuthenticated(true);

      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);

      addBotMessage(
        "🎉 Successfully authenticated with Salesforce! You can now ask me about your CRM data."
      );
    } else if (authResult === "error") {
      const errorMessage = urlParams.get("message") || "Authentication failed";
      addBotMessage(
        `❌ Authentication failed: ${decodeURIComponent(errorMessage)}`
      );

      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    // Add welcome message
    addBotMessage(
      "👋 Hello! I'm your Salesforce AI assistant. I can help you with both general questions and Salesforce data queries. For Salesforce data, you'll need to authenticate first."
    );
  }, []);

  const checkAuthenticationStatus = async () => {
    try {
      setAuthLoading(true);
      const status = await ApiService.checkAuthStatus();
      setIsAuthenticated(status.authenticated);
      setSessionId(status.sessionId || ApiService.getSessionId());
    } catch (error) {
      console.error("Failed to check auth status:", error);
      setIsAuthenticated(false);
    } finally {
      setAuthLoading(false);
    }
  };

  const addBotMessage = (content, metadata = {}) => {
    const newMessage = {
      id: Date.now(),
      type: "bot",
      content,
      timestamp: new Date(),
      ...metadata,
    };
    setMessages((prev) => [...prev, newMessage]);
  };

  const addUserMessage = (content) => {
    const newMessage = {
      id: Date.now(),
      type: "user",
      content,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, newMessage]);
  };

  const handleLogin = async () => {
    try {
      setAuthLoading(true);
      const { authUrl } = await ApiService.getLoginUrl();
      window.location.href = authUrl;
    } catch (error) {
      console.error("Login failed:", error);
      addBotMessage("❌ Failed to initiate login. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      setAuthLoading(true);
      await ApiService.signOut();
      setIsAuthenticated(false);
      setSessionId(null);
      addBotMessage("👋 You have been signed out successfully.");
    } catch (error) {
      console.error("Sign out failed:", error);
      addBotMessage(
        "⚠️ Sign out failed, but your session has been cleared locally."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!inputMessage.trim() || isLoading) return;

    const messageText = inputMessage;
    setInputMessage("");

    addUserMessage(messageText);
    setIsLoading(true);

    try {
      const response = await ApiService.sendMessage(messageText);

      let botMessage = response.response;
      const metadata = {
        intent: response.intent,
        toolUsed: response.toolUsed,
        requiresAuth: response.requiresAuth,
      };

      if (response.requiresAuth) {
        // Provide a concise authentication prompt; button will render in UI
        botMessage =
          "🔐 Salesforce authentication required to fulfill this request.";
      }

      addBotMessage(botMessage, metadata);
    } catch (error) {
      console.error("Error sending message:", error);
      addBotMessage("❌ Sorry, I encountered an error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const formatMessage = (content, type) => {
    if (type === "bot") {
      return (
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          className="prose prose-sm max-w-none prose-p:my-1 prose-pre:bg-gray-900 prose-pre:text-gray-100 prose-code:text-blue-700 prose-li:my-0"
          components={{
            code({ inline, className, children, ...props }) {
              const match = /language-(\w+)/.exec(className || "");
              return !inline ? (
                <pre
                  className="rounded-md p-3 overflow-auto bg-gray-900 text-gray-100 text-xs"
                  {...props}
                >
                  <code>{children}</code>
                </pre>
              ) : (
                <code
                  className="px-1 py-0.5 rounded bg-gray-200 text-gray-800 text-xs"
                  {...props}
                >
                  {children}
                </code>
              );
            },
          }}
        >
          {content}
        </ReactMarkdown>
      );
    }
    // user message simple text with line breaks
    return content.split("\n").map((line, index, arr) => (
      <span key={index}>
        {line}
        {index < arr.length - 1 && <br />}
      </span>
    ));
  };

  return (
    <div className="flex flex-col h-[600px] border border-gray-200 rounded-lg bg-white shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-t-lg">
        <div className="flex items-center space-x-2">
          <MessageSquare className="w-5 h-5" />
          <h2 className="font-semibold">Salesforce AI Assistant</h2>
        </div>

        <div className="flex items-center space-x-3">
          {/* Authentication Status */}
          <div className="flex items-center space-x-2">
            {authLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isAuthenticated ? (
              <>
                <CheckCircle className="w-4 h-4 text-green-300" />
                <span className="text-sm">Authenticated</span>
                <button
                  onClick={handleSignOut}
                  className="p-1 hover:bg-blue-800 rounded transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4 text-red-300" />
                <span className="text-sm">Not Authenticated</span>
                <button
                  onClick={handleLogin}
                  className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-sm rounded transition-colors"
                  disabled={authLoading}
                >
                  Authenticate
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gradient-to-b from-gray-50 to-white">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${
              message.type === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`flex items-start space-x-2 max-w-xs lg:max-w-md ${
                message.type === "user"
                  ? "flex-row-reverse space-x-reverse"
                  : ""
              }`}
            >
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                  message.type === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-200 text-gray-600"
                }`}
              >
                {message.type === "user" ? (
                  <User className="w-4 h-4" />
                ) : (
                  <Bot className="w-4 h-4" />
                )}
              </div>

              {/* Message bubble */}
              <div
                className={`p-3 rounded-lg ${
                  message.type === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-800"
                }`}
              >
                <div className="text-sm">
                  {formatMessage(message.content, message.type)}
                </div>

                {/* Message metadata */}
                {message.intent && message.type === "bot" && (
                  <div className="mt-2 text-xs flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
                      Intent: {message.intent.intent}
                    </span>
                    {message.toolUsed && (
                      <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
                        Tool: {message.toolUsed}
                      </span>
                    )}
                    {message.intent?.entity_value && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                        Entity: {message.intent.entity_value}
                      </span>
                    )}
                  </div>
                )}

                {message.requiresAuth &&
                  !isAuthenticated &&
                  message.type === "bot" && (
                    <div className="mt-3 flex flex-col gap-2">
                      <button
                        onClick={handleLogin}
                        className="group inline-flex items-center justify-center gap-2 rounded-md bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white text-sm font-medium px-4 py-2 shadow-md hover:shadow-lg transition-all focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-green-500"
                      >
                        <Lock className="w-4 h-4" />
                        <span>Authenticate with Salesforce</span>
                        <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                      <p className="text-[11px] leading-snug text-gray-500">
                        Secure OAuth login • We never store your credentials.
                        Once authenticated you can ask about accounts, contacts,
                        opportunities and more.
                      </p>
                    </div>
                  )}

                <div className="text-xs opacity-70 mt-1">
                  {message.timestamp.toLocaleTimeString()}
                </div>
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="flex items-start space-x-2">
              <div className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-gray-100 text-gray-800 p-3 rounded-lg">
                <div className="flex items-center space-x-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Thinking...</span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 p-4 bg-gray-50/60 backdrop-blur-sm">
        <div className="flex space-x-2">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Ask about Salesforce data or general questions..."
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white/70 backdrop-blur placeholder:text-gray-400"
            disabled={isLoading}
          />
          <button
            onClick={sendMessage}
            disabled={isLoading || !inputMessage.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center shadow-sm hover:shadow"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="mt-2 text-xs text-gray-500 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-gray-200 rounded-full shadow-sm">
            💡 Try: <span className="font-medium">"Show recent accounts"</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-gray-200 rounded-full shadow-sm">
            🔍 <span className="font-medium">"Find contacts at Acme"</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-gray-200 rounded-full shadow-sm">
            🤝 <span className="font-medium">"Pipeline opportunities"</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default ChatBot;
