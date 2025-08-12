import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import Joi from "joi";
import DOMPurify from "isomorphic-dompurify";
import winston from "winston";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SalesforceAuth } from "./auth/salesforce-auth.js";
import { SalesforceTool } from "./tools/salesforce-tool.js";
import { GeminiAIService } from "./services/gemini-ai.js";
import { getSessionManager } from "./services/session-manager.js";
import { SalesforceMCPServer } from "./services/mcp-server.js";

dotenv.config();

// Logger setup
const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: "salesforce-chatbot" },
  transports: [
    new winston.transports.Console({
      format: winston.format.simple(),
    }),
  ],
});

const app = express();

// Rate limiting
const chatRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,
  message: { error: "Too many chat requests, please try again later." },
});

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  message: {
    error: "Too many authentication attempts, please try again later.",
  },
});

// Middleware
app.use(
  cors({
    origin:
      process.env.NODE_ENV === "production"
        ? process.env.FRONTEND_URL
        : "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());

// Session middleware
const attachSession = (req, res, next) => {
  const sessionId = req.headers["x-session-id"] || req.query.sessionId;
  req.sessionId = sessionId;
  req.session = sessionManager.getSession(sessionId);
  next();
};

// Initialize services
const salesforceAuth = new SalesforceAuth();
const salesforceTool = new SalesforceTool();
const geminiAI = new GeminiAIService();
const sessionManager = getSessionManager();

// Initialize MCP server conditionally
let mcpServer = null;
try {
  mcpServer = new SalesforceMCPServer();
  logger.info("MCP server initialized successfully");
} catch (error) {
  logger.warn("MCP server initialization failed, continuing without MCP", {
    error: error.message,
  });
}

// Input validation
const chatMessageSchema = Joi.object({
  message: Joi.string()
    .min(1)
    .max(500)
    .required()
    .regex(/^[a-zA-Z0-9\s\.\,\?\!\-\_\@\#\$\%\^\&\*\(\)\[\]]*$/),
});

const validateChatInput = (req, res, next) => {
  const { error, value } = chatMessageSchema.validate(req.body);

  if (error) {
    logger.warn("Invalid input received", {
      error: error.details[0].message,
      ip: req.ip,
    });
    return res.status(400).json({
      error: "Invalid input",
      details: error.details[0].message,
    });
  }

  req.body.message = DOMPurify.sanitize(value.message);
  next();
};

// Health check endpoint
app.get("/health", async (req, res) => {
  const health = {
    status: "OK",
    timestamp: new Date().toISOString(),
    services: {
      salesforce: "unknown",
    },
  };

  try {
    const response = await fetch(
      `${process.env.SALESFORCE_LOGIN_URL}/services/oauth2/token`,
      {
        method: "HEAD",
      }
    );
    health.services.salesforce = response.ok ? "OK" : "ERROR";
  } catch (error) {
    health.services.salesforce = "ERROR";
    health.status = "DEGRADED";
  }

  const statusCode = health.status === "OK" ? 200 : 503;
  res.status(statusCode).json(health);
});

// Authentication routes
app.get("/auth/login", authRateLimit, (req, res) => {
  try {
    logger.info("Auth login request", { ip: req.ip });
    const authUrl = salesforceAuth.getAuthUrl();

    // Create a new session
    const session = sessionManager.createSession(null);

    logger.debug("Auth URL generated", { authUrl, sessionId: session.id });
    res.status(200).json({
      authUrl,
      sessionId: session.id,
    });
  } catch (error) {
    logger.error("Auth login failed", { error: error.message, ip: req.ip });
    res.status(500).json({ error: error.message });
  }
});

app.get("/auth/callback", authRateLimit, async (req, res) => {
  try {
    const { code, state, error, error_description } = req.query;
    const sessionId = req.query.state; // We can use state to track session

    // Log all query parameters for debugging
    logger.info("Auth callback received", {
      code: !!code,
      state,
      sessionId,
      error,
      error_description,
      ip: req.ip,
    });

    // Check if Salesforce returned an error
    if (error) {
      const errorMsg = error_description || error;
      logger.error("Salesforce OAuth error", { error, error_description });
      return res.redirect(
        `http://localhost:5173?auth=error&message=${encodeURIComponent(
          errorMsg
        )}`
      );
    }

    // Check if code is present
    if (!code) {
      logger.error("No authorization code received", {
        queryParams: req.query,
      });
      return res.redirect(
        `http://localhost:5173?auth=error&message=${encodeURIComponent(
          "No authorization code received from Salesforce"
        )}`
      );
    }

    // Exchange code for tokens
    const tokens = await salesforceAuth.exchangeCodeForTokens(code);

    // Update session with tokens
    if (sessionId) {
      const session = sessionManager.updateSessionTokens(sessionId, tokens);
      if (session) {
        logger.info("Authentication successful", {
          sessionId,
          instanceUrl: tokens.instance_url,
        });
        return res.redirect(
          `http://localhost:5173?auth=success&sessionId=${sessionId}`
        );
      }
    }

    // Fallback: create new session
    const session = sessionManager.createSession("user", tokens);
    logger.info("Authentication successful - new session", {
      sessionId: session.id,
      instanceUrl: tokens.instance_url,
    });

    res.redirect(`http://localhost:5173?auth=success&sessionId=${session.id}`);
  } catch (error) {
    logger.error("Auth callback failed", { error: error.message, ip: req.ip });
    res.redirect(
      `http://localhost:5173?auth=error&message=${encodeURIComponent(
        error.message
      )}`
    );
  }
});

app.get("/auth/status", attachSession, (req, res) => {
  const isAuthenticated = sessionManager.isSessionAuthenticated(req.sessionId);
  logger.debug("Auth status checked", {
    sessionId: req.sessionId,
    authenticated: isAuthenticated,
  });
  res.json({
    authenticated: isAuthenticated,
    sessionId: req.sessionId,
  });
});

app.post("/auth/signout", attachSession, (req, res) => {
  try {
    const destroyed = sessionManager.destroySession(req.sessionId);
    logger.info("User signed out", {
      sessionId: req.sessionId,
      destroyed,
    });
    res.json({
      success: true,
      message: "Successfully signed out",
    });
  } catch (error) {
    logger.error("Signout failed", { error: error.message });
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Chat endpoint
app.post(
  "/chat",
  chatRateLimit,
  validateChatInput,
  attachSession,
  async (req, res) => {
    try {
      const { message } = req.body;

      logger.info("Chat request received", {
        messageLength: message.length,
        sessionId: req.sessionId,
        ip: req.ip,
      });

      // Check if user is authenticated for Salesforce queries
      const isAuthenticated = sessionManager.isSessionAuthenticated(
        req.sessionId
      );

      // Analyze user intent with Gemini AI
      const intentAnalysis = await geminiAI.analyzeUserIntent(message);

      logger.debug("Intent analysis result", {
        sessionId: req.sessionId,
        intent: intentAnalysis,
      });

      if (intentAnalysis.intent === "SALESFORCE_REQUIRED") {
        // Check authentication for Salesforce queries
        if (!isAuthenticated) {
          sessionManager.addChatMessage(req.sessionId, {
            role: "user",
            content: message,
          });
          sessionManager.addChatMessage(req.sessionId, {
            role: "assistant",
            content:
              "Please authenticate with Salesforce first to access your CRM data.",
            intent: intentAnalysis,
          });
          return res.json({
            response:
              "Please authenticate with Salesforce first to access your CRM data.",
            requiresAuth: true,
            intent: intentAnalysis,
          });
        }

        // Get session tokens and call MCP tool
        const tokens = sessionManager.getSessionTokens(req.sessionId);
        if (!tokens) {
          return res.json({
            response: "Your session has expired. Please authenticate again.",
            requiresAuth: true,
          });
        }

        // Set tokens for MCP server if available
        if (mcpServer) {
          mcpServer.setTokens(tokens);
        }

        try {
          // Call the appropriate MCP tool based on intent
          let salesforceData = null;
          if (intentAnalysis.suggested_tool && mcpServer) {
            // Use entity_value if available, otherwise fallback to message
            const queryValue = intentAnalysis.entity_value || message;
            const action = intentAnalysis.action;
            salesforceData = await mcpServer.callTool(
              intentAnalysis.suggested_tool,
              { query: queryValue, limit: 5, action },
              tokens
            );
          } else if (!mcpServer) {
            // Fallback to direct Salesforce tool usage
            const tool = new SalesforceTool();
            tool.setTokens(tokens);

            const queryValue = intentAnalysis.entity_value || message;
            const action = intentAnalysis.action;
            switch (intentAnalysis.suggested_tool) {
              case "search_accounts":
                salesforceData = {
                  content: [
                    {
                      text: JSON.stringify(
                        await tool.searchAccounts({
                          query: queryValue,
                          limit: 5,
                          action,
                        })
                      ),
                    },
                  ],
                };
                break;
              case "search_contacts":
                salesforceData = {
                  content: [
                    {
                      text: JSON.stringify(
                        await tool.searchContacts({
                          query: queryValue,
                          limit: 5,
                          action,
                        })
                      ),
                    },
                  ],
                };
                break;
              case "search_opportunities":
                salesforceData = {
                  content: [
                    {
                      text: JSON.stringify(
                        await tool.searchOpportunities({
                          query: queryValue,
                          limit: 5,
                          action,
                        })
                      ),
                    },
                  ],
                };
                break;
              case "search_leads":
                salesforceData = {
                  content: [
                    {
                      text: JSON.stringify(
                        await tool.searchLeads({
                          query: queryValue,
                          limit: 5,
                          action,
                        })
                      ),
                    },
                  ],
                };
                break;
              default:
                logger.debug("No fallback available for tool", {
                  tool: intentAnalysis.suggested_tool,
                });
            }
          }

          // Generate response with Gemini AI using Salesforce data
          const response = await geminiAI.generateResponse(message, {
            salesforceData: salesforceData?.content?.[0]?.text
              ? JSON.parse(salesforceData.content[0].text)
              : null,
            intent: intentAnalysis,
            history: sessionManager.getChatHistory(req.sessionId),
          });

          logger.info("Salesforce chat response sent", {
            sessionId: req.sessionId,
            tool: intentAnalysis.suggested_tool,
            responseLength: response.length,
          });

          sessionManager.addChatMessage(req.sessionId, {
            role: "user",
            content: message,
          });
          sessionManager.addChatMessage(req.sessionId, {
            role: "assistant",
            content: response,
            intent: intentAnalysis,
            tool: intentAnalysis.suggested_tool,
            entity: intentAnalysis.entity_value,
            action: intentAnalysis.action,
          });

          return res.json({
            response,
            intent: intentAnalysis,
            toolUsed: intentAnalysis.suggested_tool,
          });
        } catch (salesforceError) {
          logger.error("Salesforce data retrieval failed", {
            sessionId: req.sessionId,
            error: salesforceError.message,
          });

          const fallbackResponse = await geminiAI.generateResponse(
            "I encountered an error accessing your Salesforce data. Please try again or rephrase your question."
          );

          return res.json({
            response: fallbackResponse,
            error: "Salesforce data access failed",
            intent: intentAnalysis,
          });
        }
      } else {
        // Handle general chat without Salesforce data
        const response = await geminiAI.generateResponse(message, {
          history: sessionManager.getChatHistory(req.sessionId),
        });

        logger.info("General chat response sent", {
          sessionId: req.sessionId,
          responseLength: response.length,
        });

        sessionManager.addChatMessage(req.sessionId, {
          role: "user",
          content: message,
        });
        sessionManager.addChatMessage(req.sessionId, {
          role: "assistant",
          content: response,
          intent: intentAnalysis,
        });

        return res.json({
          response,
          intent: intentAnalysis,
        });
      }
    } catch (error) {
      logger.error("Chat processing failed", {
        sessionId: req.sessionId,
        error: error.message,
        stack: error.stack,
      });
      sessionManager.addChatMessage(req.sessionId, {
        role: "user",
        content: message,
      });
      sessionManager.addChatMessage(req.sessionId, {
        role: "assistant",
        content:
          "I'm experiencing technical difficulties. Please try again later.",
      });

      res.status(500).json({
        response:
          "I'm experiencing technical difficulties. Please try again later.",
        error:
          process.env.NODE_ENV === "development" ? error.message : undefined,
      });
    }
  }
);

// Session management endpoints
app.get("/sessions/stats", (req, res) => {
  const stats = sessionManager.getSessionStats();
  res.json(stats);
});

// MCP test endpoint (development only)
if (process.env.NODE_ENV === "development") {
  app.post("/mcp/test", attachSession, async (req, res) => {
    try {
      const { tool, args } = req.body;
      const tokens = sessionManager.getSessionTokens(req.sessionId);

      if (!tokens) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      if (!mcpServer) {
        return res.status(503).json({ error: "MCP server not available" });
      }

      const result = await mcpServer.callTool(tool, args, tokens);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`, {
    environment: process.env.NODE_ENV,
    salesforceUrl: process.env.SALESFORCE_LOGIN_URL,
  });
});

// Start MCP server if requested
async function startMCPServer() {
  if (!mcpServer) {
    logger.error("MCP server not initialized, cannot start MCP mode");
    return;
  }
  try {
    const transport = new StdioServerTransport();
    await mcpServer.server.connect(transport);
    logger.info("MCP server started");
  } catch (error) {
    logger.error("Failed to start MCP server", { error: error.message });
  }
}

if (process.argv.includes("--mcp")) {
  startMCPServer().catch(console.error);
}

export default app;
