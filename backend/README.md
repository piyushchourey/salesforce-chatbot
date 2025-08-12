# Salesforce Chatbot - New Architecture

This Salesforce chatbot implements a modern architecture with AI-powered intent recognition and Model Context Protocol (MCP) for Salesforce data access.

## Architecture Overview

### Components

1. **Backend Server** (`src/server.js`)
   - Express.js REST API
   - Session management
   - Authentication handling
   - Rate limiting and security

2. **LLM Service** (`src/services/gemini-ai.js`)
   - Google Gemini AI integration
   - Intent analysis (determines if Salesforce data is needed)
   - Response generation
   - Fallback keyword-based analysis

3. **MCP Server** (`src/services/mcp-server.js`)
   - Model Context Protocol implementation
   - Salesforce-specific tools
   - Tools: accounts, contacts, opportunities, leads
   - Secure token management

4. **Session Manager** (`src/services/session-manager.js`)
   - User session handling
   - Token storage and management
   - Session cleanup and security

5. **Salesforce Tools** (`src/tools/salesforce-tool.js`)
   - SOQL query execution
   - Salesforce API integration
   - Data retrieval and formatting

6. **Authentication** (`src/auth/salesforce-auth.js`)
   - OAuth 2.0 with PKCE flow
   - Token management
   - Secure authentication

## Flow Description

### Chat Flow

1. **User sends message** → Backend receives request
2. **Gemini AI analyzes intent** → Determines if Salesforce data needed
3. **Two paths:**
   - **General Chat**: Gemini responds directly
   - **Salesforce Query**: Check authentication → Call MCP tool → Generate response

### Authentication Flow

1. **User requests login** → Server generates session + OAuth URL
2. **User authenticates** → Salesforce redirects with code
3. **Server exchanges code** → Stores tokens in session
4. **User can sign out** → Session destroyed

## Environment Configuration

Create `.env` file with:

```env
# Salesforce OAuth Configuration
SALESFORCE_CLIENT_ID=your_connected_app_client_id
SALESFORCE_CLIENT_SECRET=your_connected_app_client_secret
SALESFORCE_REDIRECT_URI=http://localhost:3001/auth/callback
SALESFORCE_LOGIN_URL=https://login.salesforce.com

# Gemini AI Configuration
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-1.5-flash
GEMINI_API_URL=https://generativelanguage.googleapis.com/v1beta

# Server Configuration
PORT=3001
NODE_ENV=development
```

## API Endpoints

### Authentication
- `GET /auth/login` - Start OAuth flow
- `GET /auth/callback` - OAuth callback
- `GET /auth/status` - Check authentication status
- `POST /auth/signout` - Sign out user

### Chat
- `POST /chat` - Send message to chatbot

### Health & Admin
- `GET /health` - Server health check
- `GET /sessions/stats` - Session statistics
- `POST /mcp/test` - Test MCP tools (dev only)

## Usage Examples

### General Chat (No Authentication Required)
```
User: "Hello, how are you?"
Bot: "Hello! I'm your Salesforce assistant..."
```

### Salesforce Queries (Authentication Required)
```
User: "Show me recent accounts"
Bot: "Here are your recent accounts..."

User: "Find contacts at Acme Corp"
Bot: "I found 5 contacts at Acme Corp..."
```

## Available MCP Tools

1. **get_account_details** - Fetch specific account information
2. **search_accounts** - Search accounts by criteria
3. **search_contacts** - Find contacts
4. **search_opportunities** - Find opportunities
5. **search_leads** - Find leads
6. **get_account_opportunities** - Get opportunities for an account

## Session Management

- Sessions are created on login
- Tokens are stored securely per session
- Sessions expire after 1 hour of inactivity
- Automatic cleanup of expired sessions

## Security Features

- Rate limiting on authentication and chat endpoints
- Input validation and sanitization
- CORS configuration
- Session-based authentication
- Secure token storage

## Development vs Production

### Development
- Detailed logging
- MCP test endpoint available
- Frontend at localhost:3000

### Production
- Info-level logging only
- No test endpoints
- HTTPS required
- Environment-specific frontend URL

## Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   - Set up Salesforce Connected App
   - Get Gemini API key
   - Update `.env` file

3. **Start server:**
   ```bash
   npm run dev  # Development
   npm start    # Production
   ```

4. **Test the API:**
   ```bash
   curl http://localhost:3001/health
   ```

## Error Handling

- Comprehensive error logging
- Graceful fallbacks for AI failures
- Session timeout handling
- Salesforce API error management

## Frontend Integration

The frontend should:
1. Store sessionId from login response
2. Include sessionId in headers: `x-session-id`
3. Handle authentication redirects
4. Provide sign-out functionality

## Monitoring

Check these endpoints for system health:
- `/health` - Overall system status
- `/sessions/stats` - Active sessions
- Server logs for detailed debugging

## Troubleshooting

### Common Issues

1. **"Authentication required" errors**
   - Check session is valid
   - Verify sessionId in headers
   - Re-authenticate if needed

2. **"Intent analysis failed" errors**
   - Check Gemini API key
   - Verify network connectivity
   - Review fallback logic

3. **"Salesforce API errors"**
   - Check OAuth configuration
   - Verify Connected App permissions
   - Review token expiration

### Debug Mode

Set `NODE_ENV=development` for:
- Detailed logs
- Test endpoints
- Error stack traces
