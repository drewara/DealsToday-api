import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    })
  : null;

export async function generateAIResponse(prompt) {
  if (!ai) {
    throw new Error("GEMINI_API_KEY is missing from your .env file.");
  }

  const abortSignal = AbortSignal.timeout(30_000);
  let response;

  try {
    response = await ai.models.generateContent({
      model: "gemini-flash-latest",
      contents: prompt,
      config: {
        abortSignal,
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });
  } catch (error) {
    if (abortSignal.aborted) {
      throw abortSignal.reason;
    }
    throw error;
  }

  if (!response.text) {
    throw new Error("The AI returned an empty response.");
  }

  return JSON.parse(response.text);
}
