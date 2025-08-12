import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import winston from "winston";
import { SalesforceTool } from "../tools/salesforce-tool.js";

const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: "mcp-server" },
  transports: [
    new winston.transports.Console({
      format: winston.format.simple(),
    }),
  ],
});

export class SalesforceMCPServer {
  constructor() {
    try {
      // Create MCP server instance
      this.server = new McpServer({
        name: process.env.MCP_SERVER_NAME || "salesforce-mcp-server",
        version: process.env.MCP_SERVER_VERSION || "1.0.0",
      });

      this.salesforceTool = new SalesforceTool();
      this.setupTools();

      logger.info("Salesforce MCP server initialized successfully");
    } catch (err) {
      logger.error("Failed to initialize MCP Server", {
        error: err.message,
        stack: err.stack,
      });
      throw err;
    }
  }

  setupTools() {
    // Register get_account_details tool
    this.server.registerTool(
      "get_account_details",
      {
        title: "Get Account Details",
        description:
          "Fetch detailed information about a specific Salesforce account",
        inputSchema: {
          accountName: z
            .string()
            .optional()
            .describe("Name of the account to search for"),
          accountId: z
            .string()
            .optional()
            .describe("Salesforce ID of the account"),
        },
      },
      async (args) => await this.handleGetAccountDetails(args)
    );

    // Register search_accounts tool
    this.server.registerTool(
      "search_accounts",
      {
        title: "Search Accounts",
        description:
          "Search for accounts in Salesforce based on various criteria",
        inputSchema: {
          query: z
            .string()
            .describe("Search query for accounts (name, industry, etc.)"),
          industry: z
            .string()
            .optional()
            .describe("Filter by specific industry"),
          limit: z
            .number()
            .default(10)
            .describe("Maximum number of results to return"),
        },
      },
      async (args) => await this.handleSearchAccounts(args)
    );

    // Register search_contacts tool
    this.server.registerTool(
      "search_contacts",
      {
        title: "Search Contacts",
        description: "Search for contacts in Salesforce",
        inputSchema: {
          query: z
            .string()
            .describe("Search query for contacts (name, email, title, etc.)"),
          accountName: z
            .string()
            .optional()
            .describe("Filter contacts by account name"),
          limit: z
            .number()
            .default(10)
            .describe("Maximum number of results to return"),
        },
      },
      async (args) => await this.handleSearchContacts(args)
    );

    // Register search_opportunities tool
    this.server.registerTool(
      "search_opportunities",
      {
        title: "Search Opportunities",
        description: "Search for opportunities in Salesforce",
        inputSchema: {
          query: z.string().describe("Search query for opportunities"),
          stage: z.string().optional().describe("Filter by opportunity stage"),
          accountName: z.string().optional().describe("Filter by account name"),
          limit: z
            .number()
            .default(10)
            .describe("Maximum number of results to return"),
        },
      },
      async (args) => await this.handleSearchOpportunities(args)
    );

    // Register search_leads tool
    this.server.registerTool(
      "search_leads",
      {
        title: "Search Leads",
        description: "Search for leads in Salesforce",
        inputSchema: {
          query: z.string().describe("Search query for leads"),
          status: z.string().optional().describe("Filter by lead status"),
          limit: z
            .number()
            .default(10)
            .describe("Maximum number of results to return"),
        },
      },
      async (args) => await this.handleSearchLeads(args)
    );

    // Register get_account_opportunities tool
    this.server.registerTool(
      "get_account_opportunities",
      {
        title: "Get Account Opportunities",
        description: "Get all opportunities for a specific account",
        inputSchema: {
          accountId: z.string().optional().describe("Salesforce account ID"),
          accountName: z
            .string()
            .optional()
            .describe("Account name to search for"),
          limit: z
            .number()
            .default(10)
            .describe("Maximum number of results to return"),
        },
      },
      async (args) => await this.handleGetAccountOpportunities(args)
    );
  }

  setTokens(tokens) {
    this.salesforceTool.setTokens(tokens);
  }

  async handleGetAccountDetails(args) {
    const { accountName, accountId } = args;

    if (!accountName && !accountId) {
      throw new Error("Either accountName or accountId is required");
    }

    try {
      const result = await this.salesforceTool.getAccountDetails(args);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Error getting account details", { error: error.message });
      return {
        content: [
          {
            type: "text",
            text: `Error getting account details: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async handleSearchAccounts(args) {
    try {
      const result = await this.salesforceTool.searchAccounts(args);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Error searching accounts", { error: error.message });
      return {
        content: [
          {
            type: "text",
            text: `Error searching accounts: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async handleSearchContacts(args) {
    try {
      const result = await this.salesforceTool.searchContacts(args);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Error searching contacts", { error: error.message });
      return {
        content: [
          {
            type: "text",
            text: `Error searching contacts: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async handleSearchOpportunities(args) {
    try {
      const result = await this.salesforceTool.searchOpportunities(args);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Error searching opportunities", { error: error.message });
      return {
        content: [
          {
            type: "text",
            text: `Error searching opportunities: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async handleSearchLeads(args) {
    try {
      const result = await this.salesforceTool.searchLeads(args);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Error searching leads", { error: error.message });
      return {
        content: [
          {
            type: "text",
            text: `Error searching leads: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async handleGetAccountOpportunities(args) {
    try {
      const result = await this.salesforceTool.getAccountOpportunities(args);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Error getting account opportunities", {
        error: error.message,
      });
      return {
        content: [
          {
            type: "text",
            text: `Error getting account opportunities: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async start() {
    try {
      const transport = new StdioServerTransport();
      await this.server.connect(transport);
      logger.info("Salesforce MCP server started successfully");
    } catch (error) {
      logger.error("Failed to start MCP server", { error: error.message });
      throw error;
    }
  }

  async connect(transport) {
    try {
      await this.server.connect(transport);
      logger.info("Salesforce MCP server connected successfully");
    } catch (error) {
      logger.error("Failed to connect MCP server", { error: error.message });
      throw error;
    }
  }

  async callTool(toolName, args, tokens) {
    // Set tokens for this request
    if (tokens) {
      this.setTokens(tokens);
    }

    try {
      // Call the appropriate handler directly
      switch (toolName) {
        case "get_account_details":
          return await this.handleGetAccountDetails(args);
        case "search_accounts":
          return await this.handleSearchAccounts(args);
        case "search_contacts":
          return await this.handleSearchContacts(args);
        case "search_opportunities":
          return await this.handleSearchOpportunities(args);
        case "search_leads":
          return await this.handleSearchLeads(args);
        case "get_account_opportunities":
          return await this.handleGetAccountOpportunities(args);
        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }
    } catch (error) {
      logger.error("Tool execution failed", {
        tool: toolName,
        error: error.message,
      });
      return {
        content: [
          {
            type: "text",
            text: `Error executing ${toolName}: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  isConnected() {
    return this.server.isConnected();
  }

  async close() {
    try {
      await this.server.close();
      logger.info("Salesforce MCP server closed successfully");
    } catch (error) {
      logger.error("Error closing MCP server", { error: error.message });
      throw error;
    }
  }
}
