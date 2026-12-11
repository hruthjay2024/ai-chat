import React, { useState, useEffect, useRef } from 'react';
import { 
  GraduationCap, 
  Send, 
  BookOpen, 
  Key, 
  Sparkles, 
  Bot, 
  User, 
  Search, 
  X, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle
} from 'lucide-react';

/**
 * Main AI-Powered College FAQ Chatbot Application Component (CampusIQ)
 */
export default function App() {
  // Chat state
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Knowledge base state
  const [faqs, setFaqs] = useState([]);
  const [searchFaq, setSearchFaq] = useState('');
  const [showKnowledgeBase, setShowKnowledgeBase] = useState(true);

  // API Key & Backend status state
  const [showSettings, setShowSettings] = useState(false);
  const [customApiKey, setCustomApiKey] = useState(localStorage.getItem('anthropic_api_key') || '');
  const [healthStatus, setHealthStatus] = useState({ apiKeyConfigured: false, mode: 'Loading...' });

  // DOM ref for auto-scrolling to bottom of chat
  const messagesEndRef = useRef(null);

  // Sample quick suggestion questions for students (mix of verified and placeholder)
  const sampleSuggestions = [
    "What is Jain University's NAAC grade?",
    "What is the attendance policy?",
    "Where is the main campus located?",
    "What is the hostel curfew policy?",
    "What is the fee for B.Tech?",
    "How do I apply for a scholarship?"
  ];

  // Fetch initial data (backend health check and FAQs)
  useEffect(() => {
    fetchHealthStatus();
    fetchKnowledgeBase();
  }, []);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  /**
   * Check backend health and API Key status
   */
  const fetchHealthStatus = async () => {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setHealthStatus({
        apiKeyConfigured: data.apiKeyConfigured,
        mode: data.mode
      });
    } catch (err) {
      console.error('Failed to reach backend health endpoint:', err);
    }
  };

  /**
   * Fetch all FAQs from backend knowledge base
   */
  const fetchKnowledgeBase = async () => {
    try {
      const res = await fetch('/api/faqs');
      const data = await res.json();
      if (data.success) {
        setFaqs(data.faqs);
      }
    } catch (err) {
      console.error('Failed to fetch knowledge base FAQs:', err);
    }
  };

  /**
   * Send question to backend API (/api/chat)
   * @param {string} textOverride - Optional text to send directly (e.g. from chip click)
   */
  const handleSendMessage = async (textOverride) => {
    const textToSend = typeof textOverride === 'string' ? textOverride : inputMessage;
    if (!textToSend || !textToSend.trim() || isLoading) return;

    const userQuery = textToSend.trim();

    // Create user message object
    const userMsgObj = {
      id: Date.now(),
      sender: 'user',
      text: userQuery,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsgObj]);
    if (typeof textOverride !== 'string') {
      setInputMessage('');
    }
    setIsLoading(true);

    try {
      // Send query to Express backend
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userQuery,
          customApiKey: customApiKey.trim() || undefined
        })
      });

      const data = await response.json();

      if (data.success) {
        const botMsgObj = {
          id: Date.now() + 1,
          sender: 'assistant',
          text: data.answer,
          source: data.source,
          note: data.note,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages((prev) => [...prev, botMsgObj]);
      } else {
        // Handle backend error
        const errorMsgObj = {
          id: Date.now() + 1,
          sender: 'assistant',
          text: data.error || "An error occurred while getting the answer.",
          isError: true,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages((prev) => [...prev, errorMsgObj]);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      const networkErrorObj = {
        id: Date.now() + 1,
        sender: 'assistant',
        text: "Could not connect to the server. Please check if the backend server is running.",
        isError: true,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, networkErrorObj]);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Save custom Anthropic API key to localStorage
   */
  const handleSaveApiKey = () => {
    localStorage.setItem('anthropic_api_key', customApiKey.trim());
    setShowSettings(false);
    fetchHealthStatus();
  };

  // Filter FAQs in drawer based on user search term
  const filteredFaqs = faqs.filter(faq => 
    faq.question.toLowerCase().includes(searchFaq.toLowerCase()) ||
    faq.category.toLowerCase().includes(searchFaq.toLowerCase()) ||
    faq.answer.toLowerCase().includes(searchFaq.toLowerCase())
  );

  return (
    <div className="app-container">
      {/* HEADER NAVBAR */}
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-icon">
            <GraduationCap size={24} />
          </div>
          <div>
            <h1 className="brand-title">
              CampusIQ <Sparkles size={16} color="#4f46e5" />
            </h1>
            <p className="brand-subtitle">AI-Powered College FAQ & DoubtQuery Resolver</p>
          </div>
        </div>

        <div className="header-actions">
          {/* Status Indicator Badge */}
          <div className={`status-badge ${healthStatus.apiKeyConfigured || customApiKey ? 'live' : 'demo'}`}>
            <span className="status-dot"></span>
            {healthStatus.apiKeyConfigured || customApiKey ? 'Claude AI Connected' : 'Demo Knowledge Mode'}
          </div>

          {/* Toggle Knowledge Base Drawer */}
          <button 
            className="btn-icon" 
            onClick={() => setShowKnowledgeBase(!showKnowledgeBase)}
            title="Toggle Knowledge Base FAQs"
          >
            <BookOpen size={16} />
            <span>Knowledge Base ({faqs.length})</span>
          </button>

          {/* Settings / API Key Modal Button */}
          <button 
            className="btn-icon" 
            onClick={() => setShowSettings(true)}
            title="Configure Anthropic Claude API Key"
          >
            <Key size={16} />
            <span>API Settings</span>
          </button>
        </div>
      </header>

      {/* MAIN LAYOUT (Chat Section + Knowledge Base Drawer) */}
      <div className="main-layout">
        
        {/* CHAT SECTION */}
        <div className="chat-section">
          
          {/* Quick Suggestion Chips */}
          <div className="suggestions-bar">
            <span className="suggestions-title">Quick Student Questions:</span>
            <div className="chips-wrapper">
              {sampleSuggestions.map((query, idx) => (
                <button 
                  key={idx} 
                  className="chip-btn"
                  onClick={() => handleSendMessage(query)}
                >
                  {query}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Messages List */}
          <div className="messages-container">
            {messages.length === 0 ? (
              <div className="welcome-box">
                <div className="welcome-icon">🎓🤖</div>
                <h3>Welcome to CampusIQ AI Support</h3>
                <p>Ask any question about college admissions, tuition deadlines, attendance policies, exam rules, or library timings!</p>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`message-row ${msg.sender}`}>
                  <div className="msg-avatar">
                    {msg.sender === 'user' ? <User size={18} /> : <Bot size={18} />}
                  </div>
                  <div className="msg-bubble">
                    <div>{msg.text}</div>
                    
                    {/* Display Source Tag or Fallback Note if applicable */}
                    {msg.sender === 'assistant' && msg.source && (
                      <div className="msg-source-tag">
                        Source: {msg.source === 'claude-api' ? 'Anthropic Claude AI' : 'College Knowledge Base'}
                      </div>
                    )}
                    {msg.note && (
                      <div className="msg-fallback-warning">
                        <AlertCircle size={14} />
                        <span>{msg.note}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {/* Typing Indicator */}
            {isLoading && (
              <div className="message-row assistant">
                <div className="msg-avatar">
                  <Bot size={18} />
                </div>
                <div className="msg-bubble">
                  <div className="typing-dots">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Chat Input Form */}
          <div className="chat-input-container">
            <form 
              className="chat-form" 
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
            >
              <input
                type="text"
                className="chat-input"
                placeholder="Ask about fees, exams, attendance, or hostel rules..."
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                disabled={isLoading}
              />
              <button 
                type="submit" 
                className="btn-send"
                disabled={!inputMessage.trim() || isLoading}
              >
                <span>Ask AI</span>
                <Send size={16} />
              </button>
            </form>
          </div>
        </div>

        {/* KNOWLEDGE BASE DRAWER (RIGHT SIDEBAR) */}
        {showKnowledgeBase && (
          <aside className="sidebar-drawer">
            <div className="drawer-header">
              <h2 className="drawer-title">
                <BookOpen size={18} color="#4f46e5" />
                <span>College Knowledge Base</span>
              </h2>
              <button className="btn-icon" onClick={() => setShowKnowledgeBase(false)}>
                <X size={16} />
              </button>
            </div>

            {/* Search Filter Box */}
            <div className="search-box">
              <input
                type="text"
                className="search-input"
                placeholder="Search FAQs..."
                value={searchFaq}
                onChange={(e) => setSearchFaq(e.target.value)}
              />
            </div>

            {/* FAQ List Cards */}
            <div className="faq-list">
              {filteredFaqs.map((faq) => (
                <div 
                  key={faq.id} 
                  className="faq-card"
                  onClick={() => handleSendMessage(faq.question)}
                  title="Click to ask this question"
                >
                  <div className="faq-category-header">
                    <span className="faq-category">{faq.category}</span>
                    {faq.verified !== undefined && (
                      <span className={`faq-verified-badge ${faq.verified ? 'true' : 'false'}`}>
                        {faq.verified ? '✓ Verified' : '⚠ Illustrative'}
                      </span>
                    )}
                  </div>
                  <div className="faq-question">{faq.question}</div>
                  <div className="faq-answer">{faq.answer}</div>
                  {faq.source && <div className="faq-source">Source: {faq.source}</div>}
                </div>
              ))}
              {filteredFaqs.length === 0 && (
                <p style={{ textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem', marginTop: '1rem' }}>
                  No matching FAQs found.
                </p>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* SETTINGS MODAL (ANTHROPIC API KEY CONFIGURATION) */}
      {showSettings && (
        <div className="modal-overlay" onClick={() => setShowSettings(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0f172a' }}>
                <Key size={18} color="#4f46e5" />
                <span>API Settings</span>
              </h3>
              <button className="btn-icon" onClick={() => setShowSettings(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: '0.85rem', color: '#475569' }}>
                The backend reads <code style={{ color: '#4f46e5', fontWeight: 600 }}>ANTHROPIC_API_KEY</code> from environment variables (.env).
                You can also specify a custom Anthropic API key here for testing:
              </p>

              <div>
                <label className="input-label">Anthropic API Key (sk-ant-...)</label>
                <input
                  type="password"
                  className="text-input"
                  placeholder="sk-ant-api03-..."
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                />
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem', color: '#64748b' }}>
                ℹ️ Note: If no API key is provided, the application operates in <strong>Demo Local Mode</strong> which directly matches queries against the 10 stored college FAQs.
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn-icon" onClick={() => setShowSettings(false)}>
                Cancel
              </button>
              <button className="btn-send" onClick={handleSaveApiKey}>
                Save & Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
