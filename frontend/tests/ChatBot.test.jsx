import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import ChatBot from "../src/components/ChatBot";
import axios from "axios";

// Mock axios
vi.mock("axios");
const mockedAxios = vi.mocked(axios);

describe("ChatBot Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock successful connection check
    mockedAxios.post.mockResolvedValue({
      data: { success: true },
    });
  });

  test("renders ChatBot component", async () => {
    render(<ChatBot />);

    expect(screen.getByText("Salesforce Assistant")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Ask me about your Salesforce data...")
    ).toBeInTheDocument();

    // Wait for welcome message
    await waitFor(() => {
      expect(
        screen.getByText(/Hello! I'm your Salesforce assistant/)
      ).toBeInTheDocument();
    });
  });

  test("displays connection status", async () => {
    render(<ChatBot />);

    await waitFor(() => {
      expect(screen.getByText("Connected")).toBeInTheDocument();
    });
  });

  test("handles message sending", async () => {
    const mockResponse = {
      data: {
        response: {
          message: "Test response from bot",
          type: "accounts",
        },
      },
    };

    mockedAxios.post.mockResolvedValueOnce({ data: { success: true } }); // Connection check
    mockedAxios.post.mockResolvedValueOnce(mockResponse); // Chat response

    render(<ChatBot />);

    const input = screen.getByPlaceholderText(
      "Ask me about your Salesforce data..."
    );
    const sendButton = screen.getByRole("button");

    fireEvent.change(input, { target: { value: "Show me accounts" } });
    fireEvent.click(sendButton);

    // Check if user message appears
    expect(screen.getByText("Show me accounts")).toBeInTheDocument();

    // Wait for bot response
    await waitFor(() => {
      expect(screen.getByText("Test response from bot")).toBeInTheDocument();
    });
  });

  test("handles suggestion clicks", async () => {
    render(<ChatBot />);

    await waitFor(() => {
      const suggestion = screen.getByText("Show me recent accounts");
      fireEvent.click(suggestion);

      const input = screen.getByPlaceholderText(
        "Ask me about your Salesforce data..."
      );
      expect(input.value).toBe("Show me recent accounts");
    });
  });

  test("handles error responses", async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { success: true } }); // Connection check
    mockedAxios.post.mockRejectedValueOnce(new Error("Network error")); // Chat error

    render(<ChatBot />);

    const input = screen.getByPlaceholderText(
      "Ask me about your Salesforce data..."
    );
    const sendButton = screen.getByRole("button");

    fireEvent.change(input, { target: { value: "Test message" } });
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(
        screen.getByText(/Sorry, I encountered an error/)
      ).toBeInTheDocument();
    });
  });

  test("disables input while loading", async () => {
    // Mock a delayed response
    mockedAxios.post.mockResolvedValueOnce({ data: { success: true } }); // Connection check
    mockedAxios.post.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({ data: { response: { message: "Delayed response" } } }),
            100
          )
        )
    );

    render(<ChatBot />);

    const input = screen.getByPlaceholderText(
      "Ask me about your Salesforce data..."
    );
    const sendButton = screen.getByRole("button");

    fireEvent.change(input, { target: { value: "Test message" } });
    fireEvent.click(sendButton);

    // Check if input is disabled while loading
    expect(input).toBeDisabled();
    expect(sendButton).toBeDisabled();
  });
});
