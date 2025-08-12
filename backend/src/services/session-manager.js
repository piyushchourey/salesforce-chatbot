import winston from "winston";

const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: "session-manager" },
  transports: [
    new winston.transports.Console({
      format: winston.format.simple(),
    }),
  ],
});

export class SessionManager {
  constructor() {
    // In-memory session storage (use Redis in production)
    this.sessions = new Map();
    this.sessionTimeout = 60 * 60 * 1000; // 1 hour
  }

  generateSessionId() {
    return (
      "sess_" +
      Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15) +
      Date.now().toString(36)
    );
  }

  createSession(userId, tokens = null) {
    const sessionId = this.generateSessionId();
    const session = {
      id: sessionId,
      userId,
      tokens,
      isAuthenticated: !!tokens,
      createdAt: new Date(),
      lastActivity: new Date(),
      expiresAt: new Date(Date.now() + this.sessionTimeout),
      chatHistory: [], // store recent conversation turns
    };

    this.sessions.set(sessionId, session);

    logger.info("Session created", {
      sessionId,
      userId,
      isAuthenticated: session.isAuthenticated,
    });

    return session;
  }

  getSession(sessionId) {
    if (!sessionId) return null;

    const session = this.sessions.get(sessionId);
    if (!session) return null;

    // Check if session has expired
    if (new Date() > session.expiresAt) {
      this.destroySession(sessionId);
      return null;
    }

    // Update last activity
    session.lastActivity = new Date();
    session.expiresAt = new Date(Date.now() + this.sessionTimeout);

    return session;
  }

  updateSessionTokens(sessionId, tokens) {
    const session = this.getSession(sessionId);
    if (!session) return null;

    session.tokens = tokens;
    session.isAuthenticated = true;
    session.lastActivity = new Date();

    logger.info("Session tokens updated", { sessionId });
    return session;
  }

  destroySession(sessionId) {
    if (!sessionId) return false;

    const deleted = this.sessions.delete(sessionId);
    if (deleted) {
      logger.info("Session destroyed", { sessionId });
    }

    return deleted;
  }

  isSessionAuthenticated(sessionId) {
    const session = this.getSession(sessionId);
    return session?.isAuthenticated || false;
  }

  getSessionTokens(sessionId) {
    const session = this.getSession(sessionId);
    return session?.tokens || null;
  }

  addChatMessage(sessionId, message) {
    const session = this.getSession(sessionId);
    if (!session) return;
    // Sanitize minimal fields
    const entry = {
      role: message.role, // 'user' | 'assistant'
      content: message.content?.slice(0, 4000), // limit size
      intent: message.intent,
      tool: message.tool,
      entity: message.entity,
      action: message.action,
      timestamp: new Date(),
    };
    session.chatHistory.push(entry);
    // Keep only last 30 messages
    if (session.chatHistory.length > 30) {
      session.chatHistory = session.chatHistory.slice(-30);
    }
  }

  getChatHistory(sessionId) {
    const session = this.getSession(sessionId);
    return session?.chatHistory || [];
  }

  // Cleanup expired sessions (should be called periodically)
  cleanupExpiredSessions() {
    const now = new Date();
    let cleanedCount = 0;

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(sessionId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      logger.info("Cleaned up expired sessions", { count: cleanedCount });
    }

    return cleanedCount;
  }

  // Get session stats
  getSessionStats() {
    const totalSessions = this.sessions.size;
    const authenticatedSessions = Array.from(this.sessions.values()).filter(
      (session) => session.isAuthenticated
    ).length;

    return {
      total: totalSessions,
      authenticated: authenticatedSessions,
      unauthenticated: totalSessions - authenticatedSessions,
    };
  }
}

// Start periodic cleanup
let sessionManager = null;

export function getSessionManager() {
  if (!sessionManager) {
    sessionManager = new SessionManager();

    // Cleanup expired sessions every 15 minutes
    setInterval(() => {
      sessionManager.cleanupExpiredSessions();
    }, 15 * 60 * 1000);
  }

  return sessionManager;
}
