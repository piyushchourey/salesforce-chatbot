# Salesforce ChatBot

A modern, full-stack chatbot application that integrates with Salesforce to provide intelligent access to your CRM data through natural language queries.

## 🚀 Features

- **Interactive Chat Interface**: Modern React-based chat UI with real-time messaging
- **Salesforce Integration**: Direct integration with Salesforce APIs using JSForce
- **Natural Language Processing**: Ask questions about your Salesforce data in plain English
- **Data Visualization**: View query results in formatted tables
- **Responsive Design**: Works seamlessly on desktop and mobile devices
- **Secure Authentication**: Salesforce OAuth and username/password authentication support
- **Docker Support**: Easy deployment with Docker and Docker Compose

## 🏗️ Architecture

```
salesforce-chatbot/
├── backend/          # Node.js Express server
├── frontend/         # React application with Vite
├── docker-compose.yml
└── README.md
```

### Backend (Node.js + Express)
- **Authentication**: Salesforce login and session management
- **API Routes**: RESTful endpoints for chat and Salesforce operations
- **Data Processing**: Query execution and response formatting
- **Security**: CORS, Helmet, and environment-based configuration

### Frontend (React + Vite)
- **Modern UI**: Tailwind CSS with responsive design
- **Real-time Chat**: Interactive messaging interface
- **Data Display**: Table views for Salesforce records
- **State Management**: React hooks for application state

## 📋 Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Salesforce Developer Account
- Docker (optional, for containerized deployment)

## ⚙️ Setup Instructions

### 1. Clone the Repository

```bash
git clone <repository-url>
cd salesforce-chatbot
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in the backend directory:

```env
# Salesforce Configuration
SALESFORCE_CLIENT_ID=your_client_id_here
SALESFORCE_CLIENT_SECRET=your_client_secret_here
SALESFORCE_USERNAME=your_username_here
SALESFORCE_PASSWORD=your_password_here
SALESFORCE_SECURITY_TOKEN=your_security_token_here
SALESFORCE_LOGIN_URL=https://login.salesforce.com

# Server Configuration
PORT=3000
NODE_ENV=development

# JWT Secret (for session management if needed)
JWT_SECRET=your_jwt_secret_here
```

### 3. Frontend Setup

```bash
cd frontend
npm install
```

### 4. Salesforce Configuration

1. **Create a Connected App** in Salesforce:
   - Go to Setup → App Manager → New Connected App
   - Enable OAuth Settings
   - Add callback URLs
   - Note the Consumer Key and Consumer Secret

2. **Get Security Token**:
   - Go to Personal Settings → Reset My Security Token
   - Check your email for the security token

3. **Update Environment Variables** with your Salesforce credentials

## 🚀 Running the Application

### Development Mode

**Terminal 1 (Backend):**
```bash
cd backend
npm run dev
```

**Terminal 2 (Frontend):**
```bash
cd frontend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000

### Production Mode with Docker

```bash
docker-compose up -d
```

## 🧪 Testing

### Backend Tests
```bash
cd backend
npm test
```

### Frontend Tests
```bash
cd frontend
npm test
```

## 📖 Usage Examples

Once the application is running, you can ask questions like:

- "Show me recent accounts"
- "Find contacts for account ABC Corp"
- "What are my open opportunities?"
- "Show me new leads"
- "Display open cases"

The chatbot will interpret your natural language queries and return formatted Salesforce data.

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/salesforce` - Authenticate with Salesforce

### Chat
- `POST /api/chat` - Send a message to the chatbot

### Salesforce Operations
- `POST /api/salesforce/query` - Execute SOQL queries

### Health Check
- `GET /health` - Check server status

## 🛠️ Available Scripts

### Backend
- `npm start` - Start production server
- `npm run dev` - Start development server with nodemon
- `npm test` - Run Jest tests

### Frontend
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm test` - Run Vitest tests

## 🔒 Security Considerations

- Environment variables for sensitive data
- CORS configuration for frontend access
- Helmet.js for security headers
- Input validation and sanitization
- Secure Salesforce authentication

## 🐳 Docker Deployment

The application includes Docker configuration for easy deployment:

1. **Development**: Use docker-compose for local development
2. **Production**: Configure environment variables and run with Docker Compose
3. **Scaling**: Use Docker Swarm or Kubernetes for production scaling

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Troubleshooting

### Common Issues

1. **Salesforce Authentication Fails**
   - Verify credentials in `.env` file
   - Check security token is appended to password
   - Ensure IP is whitelisted in Salesforce

2. **CORS Errors**
   - Verify backend server is running on port 3000
   - Check frontend proxy configuration in vite.config.js

3. **Dependencies Issues**
   - Clear node_modules and reinstall: `rm -rf node_modules && npm install`
   - Verify Node.js version compatibility

### Support

For issues and questions:
- Check the GitHub Issues page
- Review Salesforce API documentation
- Verify environment configuration

## 🔄 Version History

- **v1.0.0**: Initial release with basic chat functionality
- **v1.1.0**: Added data visualization and improved UI
- **v1.2.0**: Docker support and production deployment

---

Built with ❤️ using React, Node.js, and Salesforce APIs
