/**
 * AI-Powered College DoubtQuery Resolver - Server API
 * 
 * Tech Stack: Express.js, Node.js, Anthropic Claude API (@anthropic-ai/sdk)
 * 
 * Features:
 * 1. Loads college FAQ knowledge base from data/knowledge_base.json
 * 2. Combines knowledge base content into system prompt instructions for Claude API
 * 3. Enforces strict requirement: Only answer based on provided info, otherwise return:
 *    "I'm not sure, please check with the college office."
 * 4. Provides local fallback matching when ANTHROPIC_API_KEY is not set (demo mode)
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Anthropic } = require('@anthropic-ai/sdk');

// Load environment variables from .env file
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5050;

// Enable CORS and JSON body parsing middleware
app.use(cors());
app.use(express.json());

// Path to knowledge base JSON file
const KNOWLEDGE_BASE_PATH = path.join(__dirname, 'data', 'knowledge_base.json');

/**
 * Helper function to load FAQs from knowledge_base.json
 * @returns {Array} List of FAQ objects
 */
function loadKnowledgeBase() {
  try {
    const rawData = fs.readFileSync(KNOWLEDGE_BASE_PATH, 'utf-8');
    return JSON.parse(rawData);
  } catch (error) {
    console.error('Error reading knowledge base JSON file:', error);
    return [];
  }
}

/**
 * Smart Local Fallback Engine (Demo Mode)
 * Used when Anthropic API Key is not configured. Matches user query with knowledge base.
 * @param {string} userQuestion - The question asked by student
 * @param {Array} faqs - Array of FAQ items
 * @returns {string} Matched answer or standardized out-of-scope response
 */
function getLocalFallbackAnswer(userQuestion, faqs) {
  const rawQuery = userQuestion.toLowerCase().trim();
  const query = rawQuery.replace(/[?.,!]/g, '');
  const UNVERIFIED_NOTE = "\n\nNote: please confirm this with the university office, as this is illustrative policy data.";

  const formatAnswer = (item) => {
    if (item.verified === false) {
      return `${item.answer}${UNVERIFIED_NOTE}`;
    }
    return item.answer;
  };

  // 1. Exact or substring match in question
  for (const faq of faqs) {
    const qText = faq.question.toLowerCase().replace(/[?.,!]/g, '');
    if (qText.includes(query) || query.includes(qText)) {
      return formatAnswer(faq);
    }
  }

  // 2. Keyword & Intent Scoring Match
  let bestFaq = null;
  let highestScore = 0;

  const rawWords = query.split(/\s+/).filter(w => w.length > 2);
  const stopWords = new Set(['what', 'when', 'where', 'how', 'does', 'the', 'is', 'are', 'for', 'with', 'and', 'about', 'can', 'you', 'tell', 'give', 'show', 'me']);
  const queryWords = rawWords.filter(w => !stopWords.has(w));

  for (const faq of faqs) {
    let score = 0;
    const questionLower = faq.question.toLowerCase();
    const categoryLower = faq.category.toLowerCase();
    const keywords = (faq.keywords || []).map(k => k.toLowerCase());

    // Check keyword phrase matches
    for (const kw of keywords) {
      if (query.includes(kw) || kw.includes(query)) {
        score += 5;
      }
    }

    // Check query words overlap with question, category, or keywords
    for (const word of queryWords) {
      const stem = word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word;

      if (questionLower.includes(word) || questionLower.includes(stem)) {
        score += 3;
      }
      if (categoryLower.includes(word) || categoryLower.includes(stem)) {
        score += 2;
      }
      for (const kw of keywords) {
        if (kw.includes(word) || kw.includes(stem)) {
          score += 2;
        }
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestFaq = faq;
    }
  }

  // If score threshold met (at least 3 points)
  if (bestFaq && highestScore >= 3) {
    return formatAnswer(bestFaq);
  }

  // Mandatory fallback answer when query is not found in knowledge base
  return "I'm not sure, please check with the college office.";
}

// ==========================================
// API ROUTES
// ==========================================

/**
 * GET /api/health
 * Returns health status and checks if Anthropic API Key is configured
 */
app.get('/api/health', (req, res) => {
  const apiKeyConfigured = Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY !== 'your_anthropic_api_key_here');
  res.json({
    status: 'ok',
    service: 'AI College DoubtQuery Resolver Backend',
    apiKeyConfigured,
    mode: apiKeyConfigured ? 'Anthropic Claude API' : 'Demo Local Matching Mode (No API Key set)'
  });
});

/**
 * GET /api/faqs
 * Serves all stored FAQ items in knowledge base to the frontend
 */
app.get('/api/faqs', (req, res) => {
  const faqs = loadKnowledgeBase();
  res.json({
    success: true,
    count: faqs.length,
    faqs
  });
});

/**
 * POST /api/chat
 * Main AI Query Endpoint
 * Accepts { message: string, customApiKey?: string }
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { message, customApiKey } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ 
        success: false, 
        error: 'Please provide a valid question in the "message" field.' 
      });
    }

    const studentQuestion = message.trim();
    const faqs = loadKnowledgeBase();

    // Determine active API Key (from request body or environment variable)
    const activeApiKey = (customApiKey && customApiKey.trim()) || process.env.ANTHROPIC_API_KEY;
    const isRealApiKey = activeApiKey && activeApiKey !== 'your_anthropic_api_key_here';

    // ----------------------------------------------------
    // CASE A: ANTHROPIC CLAUDE API INTEGRATION
    // ----------------------------------------------------
    if (isRealApiKey) {
      try {
        const anthropic = new Anthropic({ apiKey: activeApiKey });

        // Format knowledge base into structured context text for prompt
        const formattedContext = faqs.map((faq, index) => (
          `[FAQ Item ${index + 1}]
Category: ${faq.category}
Question: ${faq.question}
Verified: ${faq.verified ? 'true (Official verified data)' : 'false (Illustrative policy data)'}
Source: ${faq.source || 'N/A'}
Answer: ${faq.answer}`
        )).join('\n\n');

        // Construct System Instructions with strict boundary rule & verified handling
        const systemPrompt = `You are an AI College Assistant for Jain University students.
Your ONLY source of knowledge is the following official College Knowledge Base context:

--- COLLEGE KNOWLEDGE BASE START ---
${formattedContext}
--- COLLEGE KNOWLEDGE BASE END ---

STRICT INSTRUCTIONS & GUARDRAILS:
1. Answer the student's question accurately based ONLY on the provided College Knowledge Base above.
2. Keep your response friendly, clear, and direct.
3. VERIFIED vs UNVERIFIED DISTINCTION:
   - When answering using an entry where "Verified" is true, answer normally and confidently.
   - When answering using an entry where "Verified" is false, give the helpful answer, but add a brief note at the end of your response: "Note: please confirm this with the university office, as this is illustrative policy data."
4. If the answer to the student's question is NOT contained in or cannot be logically answered from the College Knowledge Base above, you MUST respond with EXACTLY this sentence and NOTHING ELSE:
"I'm not sure, please check with the college office."
5. Do NOT use outside knowledge, speculation, or generic college advice. Do NOT make up deadlines, fees, or policies.`;

        // Call Anthropic Claude API
        const response = await anthropic.messages.create({
          model: 'claude-3-haiku-20240307', // Fast and accurate for FAQ Q&A
          max_tokens: 350,
          temperature: 0.1, // Low temperature for factual compliance
          system: systemPrompt,
          messages: [
            { role: 'user', content: studentQuestion }
          ]
        });

        // Extract text response from Claude
        const aiAnswer = response.content[0]?.text || "I'm not sure, please check with the college office.";

        return res.json({
          success: true,
          answer: aiAnswer,
          source: 'claude-api',
          model: 'claude-3-haiku-20240307'
        });

      } catch (apiError) {
        console.error('Error calling Anthropic API:', apiError.message);
        
        // Fallback to local matching if API call fails (e.g. invalid key or network issue)
        const fallbackAnswer = getLocalFallbackAnswer(studentQuestion, faqs);
        return res.json({
          success: true,
          answer: fallbackAnswer,
          source: 'local-fallback',
          note: `API Notice: ${apiError.message || 'Claude API unavailable'}. Used local knowledge base engine.`
        });
      }
    }

    // ----------------------------------------------------
    // CASE B: DEMO MODE (No API Key provided)
    // ----------------------------------------------------
    const fallbackAnswer = getLocalFallbackAnswer(studentQuestion, faqs);

    return res.json({
      success: true,
      answer: fallbackAnswer,
      source: 'demo-mode',
      note: 'Running in Demo Mode. To use live Claude AI, set ANTHROPIC_API_KEY in .env or enter your key in settings.'
    });

  } catch (error) {
    console.error('Server error processing chat request:', error);
    res.status(500).json({
      success: false,
      error: 'An internal server error occurred while resolving your query.'
    });
  }
});

// Serve frontend static build if available
const clientBuildPath = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientBuildPath, 'index.html'));
  });
}

// Start Server
app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🚀 College DoubtQuery Resolver API Server Running!`);
  console.log(`📍 Local URL: http://localhost:${PORT}`);
  console.log(`📄 Knowledge Base loaded: ${loadKnowledgeBase().length} FAQs`);
  console.log(`====================================================`);
});
