import { GoogleGenerativeAI } from "@google/generative-ai";
import winston from "winston";

const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: "gemini-ai" },
  transports: [
    new winston.transports.Console({
      format: winston.format.simple(),
    }),
  ],
});

export class GeminiAIService {
  constructor() {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }

    this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-1.5-flash",
    });
  }

  async analyzeUserIntent(message) {
    try {
      const prompt = `
Analyze the following user message and determine if it requires Salesforce data access.

User message: "${message}"

Instructions:
1. If the message is asking for Salesforce-specific information (accounts, contacts, opportunities, leads, cases, reports, etc.), respond with "SALESFORCE_REQUIRED".
2. If the message is a general question, greeting, or doesn't require Salesforce data, respond with "GENERAL_CHAT".
3. If asking for Salesforce data, suggest which tool should be called from: get_account_details, search_accounts, search_contacts, search_opportunities, search_leads.
4. Extract the primary entity (contact name, account name, opportunity name, etc.) as "entity_value". Only the clean entity, not the whole sentence.
5. Determine the user's action intent:
   - If they ask "how many", "count", "number of", classify action as "count".
   - If they ask to "list", "show", "find", classify action as "list".
   - If they ask for specific details about a single record (e.g., "details for Acme Corp"), classify as "detail".
6. Provide an action value: one of "count", "list", "detail" (default to "list" if unclear).
7. If intent is GENERAL_CHAT, omit suggested_tool, entity_value, and action.

Response format (JSON):
{
  "intent": "SALESFORCE_REQUIRED" | "GENERAL_CHAT",
  "suggested_tool": "tool_name" (only if SALESFORCE_REQUIRED),
  "entity_value": "extracted_entity" (only if SALESFORCE_REQUIRED),
  "action": "count" | "list" | "detail" (only if SALESFORCE_REQUIRED),
  "confidence": 0.95,
  "reasoning": "Brief explanation"
}

Only respond with the JSON object, no additional text.
`;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      // Remove markdown code block if present
      const cleanedText = text.replace(/```json|```/g, "").trim();

      console.log("Gemini intent analysis", {
        message: message.substring(0, 100),
        response: cleanedText,
      });

      try {
        return JSON.parse(cleanedText);
      } catch (parseError) {
        logger.warn("Failed to parse Gemini response as JSON", {
          response: text,
          error: parseError.message,
        });

        // Heuristic fallback
        const lowerMessage = message.toLowerCase();
        const salesforceKeywords = [
          "account",
          "contact",
          "opportunity",
          "lead",
          "case",
          "salesforce",
          "crm",
          "customer",
          "prospect",
          "deal",
        ];
        const isSalesforceRelated = salesforceKeywords.some((keyword) =>
          lowerMessage.includes(keyword)
        );
        const action = /how many|count|number of/.test(lowerMessage)
          ? "count"
          : /detail|specific/.test(lowerMessage)
          ? "detail"
          : /list|show|find/.test(lowerMessage)
          ? "list"
          : undefined;

        return {
          intent: isSalesforceRelated ? "SALESFORCE_REQUIRED" : "GENERAL_CHAT",
          confidence: 0.6,
          reasoning: "Fallback heuristic analysis",
          ...(isSalesforceRelated && action ? { action } : {}),
        };
      }
    } catch (error) {
      logger.error("Error analyzing user intent with Gemini", {
        error: error.message,
      });
      return this.fallbackIntentAnalysis(message);
    }
  }

  async generateResponse(message, context = {}) {
    try {
      let prompt;
      const history = (context.history || []).slice(-10); // last 10 turns
      const historyText = history
        .map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.content}`)
        .join("\n");

      if (context.salesforceData) {
        prompt = `
You are a helpful Salesforce assistant.
Conversation so far:\n${historyText}\n\nCurrent user message: "${message}"

Relevant Salesforce data (JSON):
${JSON.stringify(context.salesforceData, null, 2)}

Instructions:
- Use prior context to resolve pronouns (e.g., "that account", "its opportunities").
- If the user references an entity previously mentioned (account/contact) and no new entity is provided, reuse the last relevant one.
- Provide concise, structured answer. If count requested, highlight the number.
- If data array is empty, clearly state no results found and suggest next steps.
`;
      } else {
        prompt = `
You are a helpful general + Salesforce-focused assistant.
Conversation so far:\n${historyText}\n\nCurrent user message: "${message}"

Instructions:
- If the user asks a general knowledge question (not requiring Salesforce), answer it directly and helpfully.
- Only ask them to authenticate when they explicitly request Salesforce CRM data.
- Do NOT respond with only a Salesforce usage hint for general questions.
`;
      }

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      logger.debug("Gemini response generated", {
        messageLength: message.length,
        responseLength: text.length,
      });

      return text;
    } catch (error) {
      logger.error("Error generating response with Gemini", {
        error: error.message,
        stack: error.stack,
      });

      const isGeneralChat =
        context.intent?.intent === "GENERAL_CHAT" ||
        /where is|what is|who is|why|how/i.test(message);

      if (isGeneralChat) {
        // Simple heuristic fallback (no hardcoded factual answers)
        const whereMatch = message.match(/where is (.+?)\??$/i);
        if (whereMatch) {
          const subject = whereMatch[1].trim();
          return `You asked where ${subject} is. I'm in a reduced capability fallback mode right now (LLM call failed), so I can't provide a detailed geographic answer. Please re-ask in a moment or ask a Salesforce-related question.`;
        }
        return "(Fallback) Temporary issue contacting the AI model. Please try again or refine your question.";
      }

      // Fallback response for Salesforce context
      if (context.salesforceData) {
        return "I found some information for you, but I'm having trouble formatting it right now. Please try again.";
      } else {
        return "I had trouble reaching the AI service. If your question is about Salesforce data, you can still ask me to fetch accounts, contacts, opportunities, or leads once authenticated.";
      }
    }
  }

  fallbackIntentAnalysis(message) {
    const lowerMessage = message.toLowerCase();

    // Salesforce-specific keywords
    const salesforceKeywords = {
      accounts: ["account", "company", "organization", "client", "customer"],
      contacts: ["contact", "person", "people", "individual", "employee"],
      opportunities: ["opportunity", "deal", "sale", "prospect", "pipeline"],
      leads: ["lead", "prospect", "potential customer"],
      general: ["salesforce", "crm", "data", "record", "information"],
    };

    for (const [category, keywords] of Object.entries(salesforceKeywords)) {
      if (keywords.some((keyword) => lowerMessage.includes(keyword))) {
        let suggestedTool = null;

        if (category === "accounts") {
          suggestedTool =
            lowerMessage.includes("search") || lowerMessage.includes("find")
              ? "search_accounts"
              : "get_account_details";
        } else if (category === "contacts") {
          suggestedTool = "search_contacts";
        } else if (category === "opportunities") {
          suggestedTool = "search_opportunities";
        } else if (category === "leads") {
          suggestedTool = "search_leads";
        }

        return {
          intent: "SALESFORCE_REQUIRED",
          suggested_tool: suggestedTool,
          confidence: 0.8,
          reasoning: `Detected ${category} keywords in fallback analysis`,
        };
      }
    }

    return {
      intent: "GENERAL_CHAT",
      confidence: 0.9,
      reasoning: "No Salesforce keywords detected",
    };
  }
}
