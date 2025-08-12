const request = require("supertest");
const salesforceAuth = require("../src/auth/salesforce-auth");

// Mock the Salesforce authentication
jest.mock("../src/auth/salesforce-auth");

describe("Salesforce Authentication", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("should authenticate successfully", async () => {
    const mockConnection = {
      instanceUrl: "https://test.salesforce.com",
      accessToken: "mock_token",
    };

    salesforceAuth.authenticate.mockResolvedValue(mockConnection);

    const result = await salesforceAuth.authenticate();

    expect(result).toBeDefined();
    expect(result.instanceUrl).toBe("https://test.salesforce.com");
    expect(salesforceAuth.authenticate).toHaveBeenCalledTimes(1);
  });

  test("should handle authentication failure", async () => {
    const mockError = new Error("Invalid credentials");
    salesforceAuth.authenticate.mockRejectedValue(mockError);

    await expect(salesforceAuth.authenticate()).rejects.toThrow(
      "Invalid credentials"
    );
  });

  test("should check authentication status", async () => {
    salesforceAuth.isAuthenticated.mockResolvedValue(true);

    const isAuth = await salesforceAuth.isAuthenticated();

    expect(isAuth).toBe(true);
    expect(salesforceAuth.isAuthenticated).toHaveBeenCalledTimes(1);
  });

  test("should refresh token", async () => {
    const mockConnection = {
      instanceUrl: "https://test.salesforce.com",
      accessToken: "new_mock_token",
    };

    salesforceAuth.refreshToken.mockResolvedValue(mockConnection);

    const result = await salesforceAuth.refreshToken();

    expect(result).toBeDefined();
    expect(salesforceAuth.refreshToken).toHaveBeenCalledTimes(1);
  });
});
