import fetch from "node-fetch";
import crypto from "crypto";

export class SalesforceAuth {
  constructor() {
    this.clientId = process.env.SALESFORCE_CLIENT_ID;
    this.clientSecret = process.env.SALESFORCE_CLIENT_SECRET;
    this.redirectUri = process.env.SALESFORCE_REDIRECT_URI;
    this.loginUrl = process.env.SALESFORCE_LOGIN_URL;

    // Store code verifier for PKCE
    this.codeVerifier = null;

    if (
      !this.clientId ||
      !this.clientSecret ||
      !this.redirectUri ||
      !this.loginUrl
    ) {
      throw new Error("Missing required Salesforce OAuth configuration");
    }
  }

  // Generate PKCE code verifier and challenge
  generatePKCE() {
    // Generate a random code verifier (43-128 characters)
    this.codeVerifier = crypto.randomBytes(32).toString("base64url");

    // Generate code challenge (SHA256 hash of code verifier)
    const codeChallenge = crypto
      .createHash("sha256")
      .update(this.codeVerifier)
      .digest("base64url");

    return {
      codeVerifier: this.codeVerifier,
      codeChallenge: codeChallenge,
    };
  }

  getAuthUrl() {
    const pkce = this.generatePKCE();

    const params = new URLSearchParams({
      response_type: "code",
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: "api refresh_token id profile email address phone",
      state: this.generateState(),
      code_challenge: pkce.codeChallenge,
      code_challenge_method: "S256",
    });

    return `${this.loginUrl}/services/oauth2/authorize?${params.toString()}`;
  }

  generateState() {
    return (
      Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15)
    );
  }

  async exchangeCodeForTokens(code) {
    if (!code) {
      throw new Error("Authorization code is required");
    }

    if (!this.codeVerifier) {
      throw new Error(
        "Code verifier not found. Please restart the OAuth flow."
      );
    }

    const response = await fetch(`${this.loginUrl}/services/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.redirectUri,
        code: code,
        code_verifier: this.codeVerifier,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        `OAuth token exchange failed: ${response.status} - ${error}`
      );
    }

    const tokens = await response.json();

    if (tokens.error) {
      throw new Error(
        `OAuth error: ${tokens.error_description || tokens.error}`
      );
    }

    // Clear the code verifier after successful exchange
    this.codeVerifier = null;

    return tokens;
  }

  async refreshToken(refreshToken) {
    if (!refreshToken) {
      throw new Error("Refresh token is required");
    }

    const response = await fetch(`${this.loginUrl}/services/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: refreshToken,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token refresh failed: ${response.status} - ${error}`);
    }

    const tokens = await response.json();

    if (tokens.error) {
      throw new Error(
        `Token refresh error: ${tokens.error_description || tokens.error}`
      );
    }

    return tokens;
  }

  async validateToken(accessToken, instanceUrl) {
    try {
      const response = await fetch(`${instanceUrl}/services/oauth2/userinfo`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      });

      return response.ok;
    } catch (error) {
      return false;
    }
  }
}
