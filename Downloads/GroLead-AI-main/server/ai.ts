import 'dotenv/config';
import { type Lead } from "../shared/schema";

// Google Gemini configuration
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || 30000);
const AI_FALLBACK_ON_ERROR = false; // Disable fallback completely

if (!GEMINI_API_KEY) {
  console.error('❌ Missing required environment variable: GEMINI_API_KEY');
  console.error('Please add GEMINI_API_KEY to your .env file');
  throw new Error('Missing required environment variable: GEMINI_API_KEY');
}

console.log('✅ Gemini API Configuration:');
console.log('- API Key:', GEMINI_API_KEY ? 'Present' : 'Missing');
console.log('- Model:', GEMINI_MODEL);
console.log('- Base URL:', GEMINI_BASE_URL);
console.log('- Timeout:', GEMINI_TIMEOUT_MS + 'ms');

// Helper function to call Gemini API
async function callGeminiAPI(prompt: string, systemPrompt?: string): Promise<string> {
  const url = `${GEMINI_BASE_URL}/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  
  // Combine system prompt and user prompt properly for Gemini
  const fullPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
  
  const requestBody = {
    contents: [{
      role: "user",
      parts: [{ text: fullPrompt }]
    }],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 4096,
      responseMimeType: "application/json"
    }
  };

  console.log('Gemini API Request:', JSON.stringify(requestBody, null, 2));

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': GEMINI_API_KEY!
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    console.log('Gemini API Response Status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API Error Response:', errorText);
      throw new Error(`Gemini API error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    console.log('Gemini API Response Data:', JSON.stringify(data, null, 2));
    
    if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
      throw new Error('Invalid response format from Gemini API');
    }

    const candidate = data.candidates[0];
    
    // Check if response was truncated due to token limit
    if (candidate.finishReason === 'MAX_TOKENS') {
      throw new Error('Response truncated due to token limit. Please reduce prompt size or increase maxOutputTokens.');
    }
    
    if (!candidate.content.parts || !candidate.content.parts[0]) {
      throw new Error('No content parts in Gemini API response');
    }

    return candidate.content.parts[0].text;
  } catch (error: any) {
    clearTimeout(timeoutId);
    console.error('❌ Gemini API Call Error:', error);
    
    if (error.name === 'AbortError') {
      throw new Error('Gemini API request timed out after ' + GEMINI_TIMEOUT_MS + 'ms');
    }
    
    // Provide more specific error messages
    if (error.message?.includes('401')) {
      throw new Error('Gemini API authentication failed. Please check your GEMINI_API_KEY');
    }
    if (error.message?.includes('403')) {
      throw new Error('Gemini API access forbidden. Please check your API key permissions');
    }
    if (error.message?.includes('429')) {
      throw new Error('Gemini API rate limit exceeded. Please try again later');
    }
    
    throw new Error('Gemini API call failed: ' + (error.message || 'Unknown error'));
  }
}

interface ScoringResult {
  score: number;
  reason: string;
  bestContactTime: string;
  suggestedActions: string[];
  textMessagePoints: {
    keyPoints: string[];
    tone: string;
    avoidMentioning: string[];
    closing: string;
  };
  callTalkingPoints: {
    opening: string;
    keyTopics: string[];
    objectionHandling: string[];
    closing: string;
  };
}

export async function scoreLeadWithAI(lead: Lead): Promise<ScoringResult> {
  console.log('Starting AI scoring for lead:', lead.name);
  console.log('Gemini API Key exists:', !!GEMINI_API_KEY);
  console.log('Gemini Model:', GEMINI_MODEL);
  console.log('Gemini Base URL:', GEMINI_BASE_URL);
  
  // Test Gemini API first with a simple request
  try {
    console.log('Testing Gemini API with simple request...');
    const testResponse = await callGeminiAPI('Say "Hello World" in JSON format: {"message": "Hello World"}', 'You are a helpful assistant that responds in JSON format.');
    console.log('Gemini test response:', testResponse);
  } catch (testError) {
    console.error('Gemini API test failed:', testError);
    throw new Error('Gemini API is not working: ' + (testError as Error).message);
  }
  
  try {
    const now = new Date();
    const lastContacted = lead.lastContacted ? new Date(lead.lastContacted) : null;
    
    const prompt = `Analyze this lead and provide scoring:

Lead: ${lead.name}
Product: ${lead.product}
Phone: ${lead.phone}
Email: ${lead.email}
City: ${lead.city}
Income: ${lead.incomeLevel}
Employment: ${lead.employment}
Status: ${lead.status}
Notes: ${lead.notes}

Score 0-100 based on:
- Income level (₹50,000+ = 40-50 points, ₹25,000-₹49,999 = 30-40 points, <₹25,000 = 20-35 points)
- Contact info completeness (complete = 15-20 points, partial = 8-14 points, minimal = 0-7 points)
- Product interest and engagement

Provide JSON response:
{
  "score": number,
  "reason": "detailed analysis",
  "bestContactTime": "YYYY-MM-DD HH:mm (IST, 6AM-8PM, 2+ hours future)",
  "suggestedActions": ["action1", "action2", "action3"],
  "textMessagePoints": {
    "keyPoints": ["point1", "point2"],
    "tone": "professional",
    "avoidMentioning": ["topic1"],
    "closing": "closing message"
  },
  "callTalkingPoints": {
    "opening": "greeting",
    "keyTopics": ["topic1", "topic2"],
    "objectionHandling": ["response1"],
    "closing": "call closing"
  }
}`;

    const systemPrompt = `You are a lead scoring AI for financial services in India. Analyze leads and provide JSON responses with:
- Score 0-100 based on income, contact info, and product interest
- Detailed reasoning for the score
- Best contact time in IST (6AM-8PM, 2+ hours future)
- 3-5 specific actions
- Personalized message and call points

Always respond with valid JSON format.`;

    const content = await callGeminiAPI(prompt, systemPrompt);
    if (!content) {
      throw new Error("No content received from Gemini API");
    }

    try {
      const result = JSON.parse(content);
      // Validate response format
      if (typeof result.score !== 'number' || 
          result.score < 0 || 
          result.score > 100 ||
          typeof result.reason !== 'string' || 
          typeof result.bestContactTime !== 'string' || 
          !Array.isArray(result.suggestedActions) ||
          result.suggestedActions.length < 3 ||
          result.suggestedActions.length > 5) {
        throw new Error("Invalid response format from Gemini API");
      }

      // Fallbacks for textMessagePoints
      const textMessagePoints = typeof result.textMessagePoints === 'object' && result.textMessagePoints !== null ? {
        keyPoints: Array.isArray(result.textMessagePoints.keyPoints) ? result.textMessagePoints.keyPoints : [],
        tone: typeof result.textMessagePoints.tone === 'string' ? result.textMessagePoints.tone : '',
        avoidMentioning: Array.isArray(result.textMessagePoints.avoidMentioning) ? result.textMessagePoints.avoidMentioning : [],
        closing: typeof result.textMessagePoints.closing === 'string' ? result.textMessagePoints.closing : ''
      } : { keyPoints: [], tone: '', avoidMentioning: [], closing: '' };

      // Fallbacks for callTalkingPoints
      const callTalkingPoints = typeof result.callTalkingPoints === 'object' && result.callTalkingPoints !== null ? {
        opening: typeof result.callTalkingPoints.opening === 'string' ? result.callTalkingPoints.opening : '',
        keyTopics: Array.isArray(result.callTalkingPoints.keyTopics) ? result.callTalkingPoints.keyTopics : [],
        objectionHandling: Array.isArray(result.callTalkingPoints.objectionHandling) ? result.callTalkingPoints.objectionHandling : [],
        closing: typeof result.callTalkingPoints.closing === 'string' ? result.callTalkingPoints.closing : ''
      } : { opening: '', keyTopics: [], objectionHandling: [], closing: '' };

      // Validate and fix date format
      let bestContactTime = result.bestContactTime;
      
      // Try to parse and reformat the date
      try {
        // Remove any extra text like "(IST)" and clean up the date
        const cleanDate = bestContactTime.replace(/\([^)]*\)/g, '').trim();
        const parsedDate = new Date(cleanDate);
        
        if (isNaN(parsedDate.getTime())) {
          throw new Error("Invalid date");
        }
        
        // Format as YYYY-MM-DD HH:mm
        const year = parsedDate.getFullYear();
        const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
        const day = String(parsedDate.getDate()).padStart(2, '0');
        const hours = String(parsedDate.getHours()).padStart(2, '0');
        const minutes = String(parsedDate.getMinutes()).padStart(2, '0');
        
        bestContactTime = `${year}-${month}-${day} ${hours}:${minutes}`;
        result.bestContactTime = bestContactTime;
      } catch (dateError) {
        console.warn('Date parsing failed, using fallback:', dateError);
        // Fallback: set to tomorrow at 6 PM IST
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(18, 0, 0, 0);
        
        const year = tomorrow.getFullYear();
        const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const day = String(tomorrow.getDate()).padStart(2, '0');
        const hours = String(tomorrow.getHours()).padStart(2, '0');
        const minutes = String(tomorrow.getMinutes()).padStart(2, '0');
        
        result.bestContactTime = `${year}-${month}-${day} ${hours}:${minutes}`;
      }

      // Convert the suggested time to a Date object
      const suggestedTime = new Date(result.bestContactTime);
      const now = new Date();

      // Add 2 hours to current time for minimum future time
      const minFutureTime = new Date(now.getTime() + (2 * 60 * 60 * 1000));

      // Check if the time is in the future (at least 2 hours ahead)
      if (suggestedTime <= minFutureTime) {
        // If not in future, set to next available time slot
        const nextAvailableTime = new Date(minFutureTime);
        
        // Set to next available hour
        nextAvailableTime.setHours(nextAvailableTime.getHours() + 1);
        nextAvailableTime.setMinutes(0);
        nextAvailableTime.setSeconds(0);
        nextAvailableTime.setMilliseconds(0);

        // Ensure it's within allowed hours (6 AM to 8 PM)
        if (nextAvailableTime.getHours() < 6) {
          nextAvailableTime.setHours(6);
        } else if (nextAvailableTime.getHours() >= 20) {
          // If after 8 PM, set to next day at 6 AM
          nextAvailableTime.setDate(nextAvailableTime.getDate() + 1);
          nextAvailableTime.setHours(6);
        }

        // Format the new time
        result.bestContactTime = nextAvailableTime.toISOString().slice(0, 16).replace('T', ' ');
      }

      // Validate time is between 6 AM and 8 PM
      const hours = suggestedTime.getHours();
      if (hours < 6 || hours >= 20) {
        // Adjust to next available time slot
        const adjustedTime = new Date(suggestedTime);
        if (hours < 6) {
          adjustedTime.setHours(6);
        } else {
          adjustedTime.setDate(adjustedTime.getDate() + 1);
          adjustedTime.setHours(6);
        }
        adjustedTime.setMinutes(0);
        adjustedTime.setSeconds(0);
        adjustedTime.setMilliseconds(0);
        
        // Format the adjusted time
        result.bestContactTime = adjustedTime.toISOString().slice(0, 16).replace('T', ' ');
      }

      return {
        score: Math.round(result.score),
        reason: result.reason,
        bestContactTime: result.bestContactTime,
        suggestedActions: result.suggestedActions,
        textMessagePoints,
        callTalkingPoints
      };
    } catch (parseError) {
      console.error('Error parsing Gemini response:', parseError);
      throw new Error('Failed to parse AI response: ' + (parseError as Error).message);
    }
  } catch (error) {
    // Avoid leaking sensitive API key details in logs
    const message = (error as any)?.response?.data?.error || (error as Error)?.message || String(error);
    console.error('Error scoring lead with AI:', message);
    console.error('Full error object:', error);
    console.error('Error type:', typeof error);
    console.error('Error name:', (error as any)?.name);
    console.error('Error stack:', (error as any)?.stack);
    
    // No fallback - let the error propagate so we can see what's wrong
    throw new Error('AI scoring failed: ' + ((error as Error)?.message || 'Unknown error'));
  }
}

export async function suggestTemplateContent({ name, category }: { name: string, category: string }): Promise<string> {
  try {
    console.log('🎯 Generating AI template suggestion for:', { name, category });
    
    const prompt = `Write a professional WhatsApp message template for the following:
Template Name: ${name}
Category: ${category}

Requirements:
- Friendly and professional tone
- Concise (under 160 characters)
- Suitable for business communication
- Use placeholders like {name}, {product}, {loanAmount}, {amount}, {city}, {income}, {employment} if relevant
- Include a clear call-to-action

Just return the message template text, no additional formatting or explanations.`;

    const systemPrompt = `You are an expert at writing WhatsApp message templates for fintech companies in India. 
Create professional, friendly messages that convert leads into customers. 
Always respond with just the message template text, nothing else.`;

    const content = await callGeminiAPI(prompt, systemPrompt);
    
    if (!content) {
      console.error('❌ No content received from Gemini API for template suggestion');
      return "";
    }
    
    // Clean up the response - remove any JSON formatting if present
    let cleanContent = content.trim();
    
    // If the response is wrapped in JSON, extract the actual content
    if (cleanContent.startsWith('{') && cleanContent.includes('"')) {
      try {
        const parsed = JSON.parse(cleanContent);
        cleanContent = parsed.message || parsed.content || parsed.text || cleanContent;
      } catch (e) {
        // If JSON parsing fails, use the raw content
        console.log('Template response is not JSON, using raw content');
      }
    }
    
    // Remove any quotes or extra formatting
    cleanContent = cleanContent.replace(/^["']|["']$/g, '').trim();
    
    console.log('✅ Generated template suggestion:', cleanContent);
    return cleanContent || "";
    
  } catch (error: any) {
    console.error('❌ Template suggestion error:', error);
    
    // Provide a fallback template
    const fallbackTemplates = {
      'pitch': `Hi {name}! 👋 I'm from Gromo, India's leading fintech platform. We have exclusive {product} offers with rates starting from 8.5% p.a. Quick approval in 24 hours! Interested to know more?`,
      'follow-up': `Hi {name}! Hope you're doing well. Just following up on our {product} discussion. We have limited-time offers available. Would you like to schedule a quick call to discuss?`,
      'reminder': `Hi {name}! This is a friendly reminder about our {product} offer. Don't miss out on our best rates! Reply YES to get started.`,
      'custom': `Hi {name}! I hope this message finds you well. I wanted to reach out regarding our {product} services that might be perfect for your needs. Would you be interested in learning more?`
    };
    
    return fallbackTemplates[category as keyof typeof fallbackTemplates] || fallbackTemplates['custom'];
  }
}