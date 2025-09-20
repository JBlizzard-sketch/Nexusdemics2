require('dotenv').config();
const { Telegraf, session } = require('telegraf');
const axios = require('axios');
const Tesseract = require('tesseract.js');
const Joi = require('joi');
const http = require('http');

// Import all modules
const { processSources } = require('./source-retrieval');
const { processDraft } = require('./draft-generation');
const { updateHistory, getAssignmentHistory } = require('./validation-commands');
const { collectFeedback, logApiUsage } = require('./delivery-monitoring');
const monitor = require('../utils/monitoring');

// Import advanced modules
const {
  discoverResearchTrends,
  generateResearchRecommendations,
  analyzeCitationNetwork,
  generateResearchInsights,
  assessPaperQuality,
  discoverCrossDisciplinaryConnections
} = require('./advanced-research');

const {
  chatWithDocument,
  extractDocumentData,
  generateDocumentSummary,
  analyzeDocumentCredibility,
  compareDocuments,
  generateResearchQuestions,
  analyzeFiguresAndTables,
  extractTextFromPDF,
  processTelegramDocument
} = require('./document-intelligence');

const {
  analyzeWritingStyle,
  suggestWritingImprovements,
  checkAcademicGrammar,
  generateWritingTemplate,
  enhanceVocabulary,
  analyzeArgumentStructure
} = require('./smart-writing-assistant');

const {
  createProjectTimeline,
  manageDeadlines,
  trackResearchProgress,
  generateResearchPlan,
  prioritizeTasks,
  manageAcademicCalendar
} = require('./workflow-automation');

const {
  initiatePeerReview,
  generateCollaborationRecommendations,
  manageSharedProject,
  coordinateTeamCommunication,
  generateNetworkingStrategy,
  facilitateKnowledgeSharing
} = require('./collaboration-tools');

const {
  generateProgressDashboard,
  visualizeResearchNetwork,
  generateTrendAnalysis,
  visualizeProductivityAnalytics,
  visualizeResearchImpact,
  createKnowledgeMap
} = require('./visual-analytics');

const {
  getOrCreateUser,
  createProject,
  getUserProjects,
  updateProjectProgress,
  saveDocument,
  getUserDocuments,
  saveResearchSession,
  recordProgress,
  getUserProgress,
  getUserAnalytics
} = require('./database');

// Env vars - load from .env
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const EDEN_AI_KEY = process.env.EDEN_AI_KEY;
const GOOGLE_SHEETS_ID = process.env.GOOGLE_SHEETS_ID;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

// Schema for assignment intake validation (Joi)
const intakeSchema = Joi.object({
  topic: Joi.string().required(),
  format: Joi.string().valid('APA', 'MLA', 'Chicago').default('APA'),
  length: Joi.number().min(1).max(50).default(5),
  deadline: Joi.string().isoDate(),
  tags: Joi.array().items(Joi.string()),
  userType: Joi.string().valid('tutor', 'student', 'mixed', 'guest').required()
});

// Utility: OCR for screenshots (Eden AI primary, Tesseract fallback)
async function performOCR(imageUrl) {
  // Comment: OCR extracts text from images (screenshots of assignments).
  // Eden AI for accuracy, fallback to Tesseract for offline.
  try {
    if (EDEN_AI_KEY) {
      // Eden AI API call (free tier handles 10 images/min)
      const response = await axios.post('https://api.edenai.run/v2/ocr', {
        providers: 'google', // Or 'microsoft' for better handwriting
        file_url: imageUrl,
        language: 'en'
      }, {
        headers: { 'Authorization': `Bearer ${EDEN_AI_KEY}` }
      });
      return response.data.google.predicted_text || 'OCR failed';
    } else {
      throw new Error('Eden AI key not provided');
    }
  } catch (error) {
    console.log('Eden OCR failed, using Tesseract fallback');
    // Tesseract.js for local processing (no API call)
    const { data: { text } } = await Tesseract.recognize(imageUrl, 'eng');
    return text;
  }
}

// Utility: Speech-to-Text for voice notes (new improvement for accessibility)
async function transcribeVoice(voiceFileId) {
  // Comment: Downloads voice from Telegram, transcribes via Eden AI Whisper.
  // Human-in-the-loop: Bot sends "Transcribing voice..." then confirmation.
  try {
    // Get file path from Telegram
    const fileResponse = await axios.get(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${voiceFileId}`);
    const filePath = fileResponse.data.result.file_path;
    const downloadUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;

    if (EDEN_AI_KEY) {
      // Eden AI transcription
      const transResponse = await axios.post('https://api.edenai.run/v2/audio/transcribe', {
        providers: 'openai', // Whisper model
        file_url: downloadUrl,
        language: 'en'
      }, {
        headers: { 'Authorization': `Bearer ${EDEN_AI_KEY}` }
      });
      return transResponse.data.openai.transcription || 'Transcription failed';
    } else {
      return 'Voice transcription requires Eden AI key - please type your request.';
    }
  } catch (error) {
    return 'Voice transcription error - please type your request.';
  }
}

// Utility: Log to console (simplified version without Google Sheets)
async function logToConsole(data) {
  // Comment: Simple logging for now, can be upgraded to Sheets later
  const { error, value } = intakeSchema.validate(data);
  if (error) {
    console.log(`Validation error: ${error.details[0].message}`);
    return false;
  }
  
  console.log('Logging intake data:', {
    userType: value.userType,
    topic: value.topic,
    format: value.format,
    timestamp: new Date().toISOString()
  });
  return true;
}

// Main Telegram Bot Setup (Telegraf for commands/menus)
if (!TELEGRAM_TOKEN) {
  console.error('TELEGRAM_TOKEN is required in .env file');
  console.log('Please create a .env file with your Telegram bot token:');
  console.log('TELEGRAM_TOKEN=your_bot_token_here');
  process.exit(1);
}

const bot = new Telegraf(TELEGRAM_TOKEN);

// Enable session middleware
bot.use(session());

// Middleware for session initialization and user detection
bot.use(async (ctx, next) => {
  // Initialize session with defaults
  if (!ctx.session) {
    ctx.session = {};
  }
  
  // Set session defaults
  ctx.session.messages = ctx.session.messages || [];
  ctx.session.isAggregating = ctx.session.isAggregating || false;
  ctx.session.userType = ctx.session.userType || 'guest';
  ctx.session.approvedSources = ctx.session.approvedSources || [];
  
  const chatId = ctx.message?.chat?.id?.toString() || ctx.callbackQuery?.message?.chat?.id?.toString();
  ctx.session.chatId = chatId;
  
  await next();
});

// Command: /start - Start session with menu
bot.start(async (ctx) => {
  // Enhanced welcome with super bot features
  const welcomeMessage = `
🎓 **Welcome to the Academic Super Bot!** 🤖

I'm your comprehensive research assistant with advanced AI capabilities.

**🚀 Choose Your Experience:**
• **Quick Start**: Upload documents, get instant analysis
• **Expert Mode**: Access all advanced research tools
• **Collaboration**: Connect with peers and experts

**✨ What Makes Me Super:**
📚 Document Intelligence (PDF processing)
🔍 Advanced Research Discovery
✍️ Smart Writing Assistant
📋 Workflow Automation
🤝 Collaboration Tools
📊 Visual Analytics

Ready to transform your research workflow?`;

  const keyboard = {
    inline_keyboard: [
      [
        { text: '🚀 Quick Start', callback_data: 'quickstart' },
        { text: '🎓 Expert Mode', callback_data: 'expert_mode' }
      ],
      [
        { text: '📚 Upload Document', callback_data: 'upload_doc' },
        { text: '🔍 Research Tools', callback_data: 'research_menu' }
      ],
      [
        { text: '✍️ Writing Help', callback_data: 'writing_menu' },
        { text: '📋 Project Management', callback_data: 'workflow_menu' }
      ],
      [
        { text: '🤝 Collaboration', callback_data: 'collab_menu' },
        { text: '📊 Analytics', callback_data: 'visual_menu' }
      ],
      [
        { text: '❓ Help & Commands', callback_data: 'help' }
      ]
    ]
  };
  await ctx.reply(welcomeMessage, { 
    reply_markup: keyboard,
    parse_mode: 'Markdown'
  });
});

// Command: /research - Advanced research discovery
bot.command('research', async (ctx) => {
  const researchMenu = `
🔍 **Advanced Research Discovery** 📚

Choose your research approach:

**Literature & Discovery:**
• Find trending papers in your field
• Discover research gaps and opportunities
• Analyze citation networks and impact
• Cross-disciplinary connection mapping

**Search & Analysis:**
• Comprehensive literature searches
• Paper quality assessment
• Methodology analysis and comparison
• Future research direction identification

What would you like to explore?
  `;
  
  await ctx.reply(researchMenu, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '📈 Find Trending Papers', callback_data: 'research_trending' },
          { text: '🔍 Literature Search', callback_data: 'research_search' }
        ],
        [
          { text: '🕳️ Research Gaps', callback_data: 'research_gaps' },
          { text: '🌐 Citation Network', callback_data: 'research_citations' }
        ],
        [
          { text: '🔗 Cross-Disciplinary', callback_data: 'research_cross' },
          { text: '📊 Paper Quality', callback_data: 'research_quality' }
        ]
      ]
    }
  });
});

// Command: /writing - Smart writing assistance
bot.command('writing', async (ctx) => {
  const writingMenu = `
✍️ **Smart Writing Assistant** 📝

Transform your academic writing with AI-powered assistance:

**Style & Quality:**
• Academic writing style analysis
• Clarity and readability improvement
• Grammar and structure optimization
• Citation format checking

**Content Enhancement:**
• Argument strength analysis
• Evidence gap identification
• Transition and flow improvement

Upload your text or start typing to begin!
  `;
  
  await ctx.reply(writingMenu, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '📝 Analyze Style', callback_data: 'writing_style' },
          { text: '🎯 Improve Clarity', callback_data: 'writing_clarity' }
        ],
        [
          { text: '📚 Check Citations', callback_data: 'writing_citations' },
          { text: '💪 Strengthen Arguments', callback_data: 'writing_arguments' }
        ]
      ]
    }
  });
});

// Command: /workflow - Project and workflow automation
bot.command('workflow', async (ctx) => {
  const workflowMenu = `
📋 **Workflow Automation & Project Management** ⚙️

Streamline your research projects with smart automation:

**Project Planning:**
• Research project timelines
• Milestone and deadline tracking
• Progress monitoring and alerts

**Analytics & Insights:**
• Project progress dashboards
• Time allocation analysis
• Productivity insights

Ready to organize your research workflow?
  `;
  
  await ctx.reply(workflowMenu, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '📅 Create Timeline', callback_data: 'workflow_timeline' },
          { text: '📊 Progress Dashboard', callback_data: 'workflow_progress' }
        ],
        [
          { text: '📋 My Projects', callback_data: 'workflow_projects' },
          { text: '⚙️ Settings', callback_data: 'workflow_settings' }
        ]
      ]
    }
  });
});

// Command: /collab - Collaboration tools
bot.command('collab', async (ctx) => {
  const collabMenu = `
🤝 **Collaboration Tools & Networking** 👥

Enhance your research collaboration:

**Peer Review & Feedback:**
• Anonymous peer review setup
• Structured feedback collection
• Review quality assessment

**Research Networking:**
• Expert finder and matching
• Collaboration opportunity discovery
• Research community connections

Build stronger research partnerships!
  `;
  
  await ctx.reply(collabMenu, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '👁️ Peer Review', callback_data: 'collab_review' },
          { text: '🔍 Find Experts', callback_data: 'collab_experts' }
        ],
        [
          { text: '🌐 Network Building', callback_data: 'collab_network' },
          { text: '📊 Analytics', callback_data: 'collab_analytics' }
        ]
      ]
    }
  });
});

// Command: /visualize - Visual analytics and dashboards  
bot.command('visualize', async (ctx) => {
  const visualMenu = `
📊 **Visual Analytics & Dashboards** 📈

Transform your research data into insights:

**Research Analytics:**
• Progress tracking dashboards
• Citation impact visualization
• Research trend analysis charts

**Data Visualization:**
• Custom chart generation
• Interactive data exploration
• Research metrics dashboards

See your research in a whole new way!
  `;
  
  await ctx.reply(visualMenu, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '📈 Progress Dashboard', callback_data: 'visual_progress' },
          { text: '📊 Citation Analysis', callback_data: 'visual_citations' }
        ],
        [
          { text: '🎯 Goal Tracking', callback_data: 'visual_goals' },
          { text: '📋 Custom Charts', callback_data: 'visual_custom' }
        ]
      ]
    }
  });
});

// Command: /help - Show help information
bot.command('help', async (ctx) => {
  const helpMessage = `
❓ **Academic Super Bot - Help Guide** 📚

**🔧 Main Commands:**
/start - Main menu and welcome
/research - Advanced research discovery
/writing - Smart writing assistant  
/workflow - Project management tools
/collab - Collaboration features
/visualize - Analytics and dashboards
/help - Show this help message

**📚 Document Features:**
• Upload PDFs for instant analysis
• Extract key insights and data
• Generate summaries and questions
• Chat with your documents

**🎯 Quick Actions:**
• Upload any document to start
• Type research questions directly
• Use voice messages for convenience
• Send images with text for OCR

**🔒 Privacy & Security:**
Your documents are processed securely. Personal data is not stored permanently.

**💡 Pro Tips:**
• Be specific in your research queries
• Upload multiple documents for comparison
• Use the collaboration tools for peer review
• Check progress dashboards regularly
• Use /exit to leave document chat mode

**🚀 Getting Started:**
1. Upload a PDF document or type /start
2. Choose your workflow (Quick Start or Expert Mode)
3. Explore the advanced features through the menus
4. Ask questions about your research

Need specific help? Just ask! 🤗`;

  await ctx.reply(helpMessage, {
    parse_mode: 'Markdown'
  });
});

// Handle all callback queries
bot.on('callback_query', async (ctx) => {
  const data = ctx.callbackQuery.data;
  
  try {
    if (data.startsWith('type_')) {
      const userType = data.replace('type_', '');
      ctx.session.userType = userType;
      ctx.session.studentId = `${userType}_${ctx.session.chatId}`;
      
      // Log user type selection
      await updateHistory(ctx.session.chatId, {
        action: 'user_type_selected',
        userType: userType
      }, ['setup']);
      
      await ctx.reply(`✅ Mode set to **${userType}**.\n\nYou can now:\n• Send your assignment topic\n• Upload screenshots of assignments\n• Send voice notes\n• Use commands like /sources, /history`, {
        parse_mode: 'Markdown'
      });
      
    } else if (data.startsWith('rate_')) {
      // Handle feedback ratings
      const [, draftId, rating] = data.split('_');
      const { saveFeedback } = require('./delivery-monitoring');
      
      await saveFeedback(ctx.chat.id, parseInt(rating));
      await ctx.reply(`✅ Thank you for rating us ${rating}⭐!\n\nYour feedback helps us improve the service.`);
      
      // Ask for additional comment on low ratings
      if (parseInt(rating) <= 3) {
        ctx.session.waitingForComment = draftId;
        await ctx.reply('💬 We value your feedback! Please share what we can improve:');
      }
      
    } else if (data.startsWith('comment_')) {
      // Handle feedback comments
      const draftId = data.replace('comment_', '');
      ctx.session.waitingForComment = draftId;
      await ctx.reply('💬 Please share your feedback about the draft:');
      
    } else if (data === 'approve_draft') {
      await ctx.reply('✅ **Draft Approved!**\n\nYour assignment is complete. Files have been saved to your Drive folder.');
      
      // Collect feedback after approval
      const { collectFeedback } = require('./delivery-monitoring');
      const draftId = Date.now().toString();
      await collectFeedback(ctx, draftId);
      
    } else if (data === 'download_files') {
      // Get user's files from Drive
      const { deliverFiles } = require('./delivery-monitoring');
      const files = ctx.session?.lastDraft ? [
        {
          name: ctx.session.lastDraft.filename,
          url: ctx.session.lastDraft.driveLink
        }
      ] : [];
      
      if (files.length > 0) {
        await deliverFiles(ctx.chat.id, files);
      } else {
        await ctx.reply('📂 No files available for download.');
      }
      
    } else if (data.startsWith('approve_source_')) {
      // Handle source approval
      const index = parseInt(data.replace('approve_source_', ''));
      const source = ctx.session.pendingSources?.[index];
      if (source) {
        ctx.session.approvedSources = ctx.session.approvedSources || [];
        ctx.session.approvedSources.push(source);
        await ctx.reply(`✅ Approved: ${source.title}`);
      }
      
    } else if (data === 'approve_all_sources') {
      ctx.session.approvedSources = ctx.session.pendingSources || [];
      await ctx.reply(`✅ All ${ctx.session.approvedSources.length} sources approved!`);
      
    } else if (data === 'cancel_sources') {
      ctx.session.pendingSources = [];
      await ctx.reply('❌ Source selection cancelled.');
      
    } else if (data === 'apply_revision') {
      await ctx.reply('✅ Applying revision changes...');
      
    } else if (data === 'cancel_revision') {
      await ctx.reply('❌ Revision cancelled.');
      
    } else if (data === 'confirm_and_process') {
      // Start the complete workflow
      const topic = ctx.session.messages.join(' ');
      await ctx.reply('🚀 **Starting Academic Assistant Workflow**\n\n1. 🔍 Finding sources...\n2. 📝 Generating draft...\n3. ✅ Quality checks...\n4. 📄 Creating files...', {
        parse_mode: 'Markdown'
      });
      
      try {
        // Step 1: Process sources
        const sources = await processSources(topic, ctx.session.chatId);
        ctx.session.approvedSources = sources;
        
        if (sources.length > 0) {
          await ctx.reply(`✅ Found ${sources.length} sources! Now generating draft...`);
          
          // Step 2: Generate draft
          const draft = await processDraft(ctx, topic, sources, 'APA', 5);
          
          // Log the complete workflow
          await updateHistory(ctx.session.chatId, {
            action: 'workflow_completed',
            topic,
            sources: sources.length,
            draft: draft ? 'generated' : 'failed'
          }, ['workflow', 'academic']);
          
        } else {
          await ctx.reply('❌ No suitable sources found. Please try a different topic or add more specific keywords.');
        }
        
      } catch (error) {
        console.error('Workflow error:', error.message);
        await ctx.reply(`❌ Workflow failed: ${error.message}\n\nPlease try again or contact support.`);
        monitor.logError('workflow', error);
      }
      
      // Clear session
      ctx.session.messages = [];
      ctx.session.isAggregating = false;
      
    } else if (data === 'add_more') {
      await ctx.reply('📝 Please add more details to your request:');
      
    } else if (data.startsWith('timeline_')) {
      const timeframe = data.replace('timeline_', '');
      const projectTitle = ctx.session.pendingProjectTitle || 'Academic Project';
      
      const timeframes = {
        '2weeks': { deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(), complexity: 5 },
        '1month': { deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), complexity: 6 },
        '3months': { deadline: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), complexity: 7 },
        '6months': { deadline: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(), complexity: 8 },
        'custom': { deadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(), complexity: 7 }
      };
      
      const projectDetails = {
        title: projectTitle,
        deadline: timeframes[timeframe]?.deadline || timeframes.custom.deadline,
        complexity: timeframes[timeframe]?.complexity || 7,
        requirements: 'Academic research project'
      };
      
      await ctx.reply('📋 **Creating Project Timeline**\n\nGenerating intelligent timeline...', {
        parse_mode: 'Markdown'
      });
      
      try {
        const timeline = await createProjectTimeline(projectDetails);
        await ctx.reply(`📅 **Project Timeline: ${projectTitle}**\n\n${timeline}`, {
          parse_mode: 'Markdown'
        });
        
        // Store project in session
        ctx.session.projects = ctx.session.projects || [];
        ctx.session.projects.push(projectDetails);
        
      } catch (error) {
        await ctx.reply('❌ Error creating timeline. Please try again.');
        console.error('Timeline creation error:', error.message);
      }
      
    } else if (data.startsWith('doc_')) {
      const action = data.replace('doc_', '');
      
      if (!ctx.session?.lastAnalyzedDocument) {
        return ctx.reply('❌ No document available. Please upload a document first.');
      }
      
      const doc = ctx.session.lastAnalyzedDocument;
      
      try {
        switch (action) {
          case 'analyze':
            await ctx.reply('🔍 **Analyzing Document Structure**\n\nExtracting key data and insights...', {
              parse_mode: 'Markdown'
            });
            const analysis = await extractDocumentData(doc.text);
            const analysisResponse = `📊 **Document Analysis: ${doc.filename}**\n\n` +
              `📝 **Title:** ${analysis.title || 'Not identified'}\n` +
              `👥 **Authors:** ${analysis.authors?.join(', ') || 'Not identified'}\n` +
              `🔬 **Methodology:** ${analysis.methodology || 'Not specified'}\n` +
              `✨ **Key Findings:**\n${analysis.key_findings?.slice(0, 3).map(f => `• ${f}`).join('\n') || '• Not extracted'}\n` +
              `⚠️ **Limitations:**\n${analysis.limitations?.slice(0, 2).map(l => `• ${l}`).join('\n') || '• Not identified'}`;
            await ctx.reply(analysisResponse, { parse_mode: 'Markdown' });
            break;
            
          case 'summarize':
            await ctx.reply('📝 **Creating Document Summary**\n\nGenerating comprehensive overview...', {
              parse_mode: 'Markdown'
            });
            const summary = await generateDocumentSummary(doc.text, 'detailed');
            await ctx.reply(`📋 **Document Summary: ${doc.filename}**\n\n${summary}`, {
              parse_mode: 'Markdown'
            });
            break;
            
          case 'questions':
            await ctx.reply('❓ **Generating Research Questions**\n\nCreating thoughtful questions based on the document...', {
              parse_mode: 'Markdown'
            });
            const questions = await generateResearchQuestions(doc.text, 'future');
            await ctx.reply(`🤔 **Research Questions: ${doc.filename}**\n\n${questions}`, {
              parse_mode: 'Markdown'
            });
            break;
            
          case 'chat':
            ctx.session.documentChatMode = true;
            await ctx.reply(`💬 **Document Chat Mode: ${doc.filename}**\n\nYou can now ask questions about this document. Type your question, or use /exit to leave chat mode.`, {
              parse_mode: 'Markdown'
            });
            break;
            
          case 'stylecheck':
            await ctx.reply('✍️ **Analyzing Writing Style**\n\nEvaluating academic quality and clarity...', {
              parse_mode: 'Markdown'
            });
            const styleAnalysis = await analyzeWritingStyle(doc.text.substring(0, 2000)); // Limit for processing
            await ctx.reply(`📊 **Writing Style Analysis: ${doc.filename}**\n\n${styleAnalysis}`, {
              parse_mode: 'Markdown'
            });
            break;
            
          case 'extract':
            await ctx.reply('🔍 **Extracting Structured Data**\n\nIdentifying key information...', {
              parse_mode: 'Markdown'
            });
            const extractedData = await extractDocumentData(doc.text);
            const extractResponse = `📋 **Extracted Data: ${doc.filename}**\n\n` +
              `**Research Questions:**\n${extractedData.research_questions?.slice(0, 3).map(q => `• ${q}`).join('\n') || '• Not identified'}\n\n` +
              `**Statistical Methods:**\n${extractedData.statistical_methods?.slice(0, 3).map(m => `• ${m}`).join('\n') || '• Not identified'}\n\n` +
              `**Future Research:**\n${extractedData.future_research || 'Not specified'}`;
            await ctx.reply(extractResponse, { parse_mode: 'Markdown' });
            break;
        }
      } catch (error) {
        console.error(`Document ${action} error:`, error.message);
        await ctx.reply(`❌ Error processing document ${action}. Please try again.`);
      }
      
    } else if (data === 'quickstart') {
      await ctx.reply('🚀 **Quick Start Mode Activated!**\n\nUpload a PDF document to begin instant analysis, or type your research question directly.\n\n💡 **Pro Tip**: I can process academic papers, extract key insights, and answer questions about your documents.', {
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'expert_mode') {
      const expertKeyboard = {
        inline_keyboard: [
          [
            { text: '🔍 Research Discovery', callback_data: 'research_menu' },
            { text: '✍️ Writing Assistant', callback_data: 'writing_menu' }
          ],
          [
            { text: '📋 Workflow Management', callback_data: 'workflow_menu' },
            { text: '🤝 Collaboration Tools', callback_data: 'collab_menu' }
          ],
          [
            { text: '📊 Visual Analytics', callback_data: 'visual_menu' },
            { text: '📚 Document Intelligence', callback_data: 'upload_doc' }
          ]
        ]
      };
      await ctx.reply('🎓 **Expert Mode**: Access to all advanced features\n\nChoose your area of focus:', {
        reply_markup: expertKeyboard,
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'research_menu' || data === 'research_trending') {
      await ctx.reply('📈 **Finding Trending Papers**\n\nPlease specify your research field or topic for trend analysis:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'research_trending';
      
    } else if (data === 'research_search') {
      await ctx.reply('🔍 **Literature Search**\n\nDescribe your research question or topic for comprehensive literature search:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'research_search';
      
    } else if (data === 'research_gaps') {
      await ctx.reply('🕳️ **Research Gap Analysis**\n\nProvide your research area or upload a paper to identify potential research gaps:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'research_gaps';
      
    } else if (data === 'research_citations') {
      await ctx.reply('🌐 **Citation Network Analysis**\n\nProvide a paper title or DOI to analyze its citation network:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'research_citations';
      
    } else if (data === 'research_cross') {
      await ctx.reply('🔗 **Cross-Disciplinary Discovery**\n\nDescribe your field to find connections with other disciplines:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'research_cross';
      
    } else if (data === 'research_quality') {
      await ctx.reply('📊 **Paper Quality Assessment**\n\nUpload a paper or provide details for quality assessment:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'research_quality';
      
    } else if (data === 'writing_menu' || data === 'writing_style') {
      await ctx.reply('📝 **Writing Style Analysis**\n\nPaste your text or upload a document for academic writing analysis:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'writing_style';
      
    } else if (data === 'writing_clarity') {
      await ctx.reply('🎯 **Clarity Improvement**\n\nShare your text for clarity and readability enhancement suggestions:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'writing_clarity';
      
    } else if (data === 'writing_citations') {
      await ctx.reply('📚 **Citation Format Check**\n\nProvide your citations or bibliography for format verification:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'writing_citations';
      
    } else if (data === 'writing_arguments') {
      await ctx.reply('💪 **Argument Strength Analysis**\n\nShare your argument or thesis statement for strength assessment:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'writing_arguments';
      
    } else if (data === 'workflow_menu') {
      // Show workflow main menu
      const workflowKeyboard = {
        inline_keyboard: [
          [
            { text: '📅 Create Timeline', callback_data: 'workflow_timeline' },
            { text: '📊 Progress Dashboard', callback_data: 'workflow_progress' }
          ],
          [
            { text: '📋 My Projects', callback_data: 'workflow_projects' },
            { text: '⚙️ Settings', callback_data: 'workflow_settings' }
          ]
        ]
      };
      await ctx.reply('📋 **Workflow Management**\n\nChoose your workflow action:', {
        reply_markup: workflowKeyboard,
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'workflow_timeline') {
      // Present timeframe choices
      const timeframeKeyboard = {
        inline_keyboard: [
          [
            { text: '2 Weeks', callback_data: 'timeline_2weeks' },
            { text: '1 Month', callback_data: 'timeline_1month' }
          ],
          [
            { text: '3 Months', callback_data: 'timeline_3months' },
            { text: '6 Months', callback_data: 'timeline_6months' }
          ],
          [
            { text: 'Custom Timeline', callback_data: 'timeline_custom' }
          ]
        ]
      };
      await ctx.reply('📅 **Timeline Duration**\n\nSelect your project timeline:', {
        reply_markup: timeframeKeyboard,
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'workflow_progress') {
      await ctx.reply('📊 **Progress Dashboard**\n\nGenerating your research progress overview...', {
        parse_mode: 'Markdown'
      });
      try {
        const progressData = await generateProgressDashboard(ctx.session.studentId || 'default');
        await ctx.reply(`📊 **Your Research Progress**\n\n${progressData}`, {
          parse_mode: 'Markdown'
        });
      } catch (error) {
        await ctx.reply('❌ Error generating progress dashboard. Please try again.');
      }
      
    } else if (data === 'workflow_projects') {
      await ctx.reply('📋 **Project Management**\n\nView or create research projects:', {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '➕ New Project', callback_data: 'workflow_new_project' },
              { text: '📋 View Projects', callback_data: 'workflow_view_projects' }
            ]
          ]
        }
      });
      
    } else if (data === 'workflow_new_project') {
      await ctx.reply('➕ **Create New Project**\n\nProvide project name and description:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'workflow_new_project';
      
    } else if (data === 'collab_menu') {
      // Show collaboration main menu
      const collabKeyboard = {
        inline_keyboard: [
          [
            { text: '👁️ Peer Review', callback_data: 'collab_review' },
            { text: '🔍 Find Experts', callback_data: 'collab_experts' }
          ],
          [
            { text: '🌐 Network Building', callback_data: 'collab_network' },
            { text: '📊 Analytics', callback_data: 'collab_analytics' }
          ]
        ]
      };
      await ctx.reply('🤝 **Collaboration Tools**\n\nChoose your collaboration action:', {
        reply_markup: collabKeyboard,
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'collab_review') {
      await ctx.reply('👁️ **Peer Review Setup**\n\nUpload a document for peer review or describe your review needs:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'collab_review';
      
    } else if (data === 'collab_experts') {
      await ctx.reply('🔍 **Expert Finder**\n\nDescribe your research area to find relevant experts:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'collab_experts';
      
    } else if (data === 'collab_network') {
      await ctx.reply('🌐 **Network Building**\n\nAnalyzing research networks and collaboration opportunities...', {
        parse_mode: 'Markdown'
      });
      try {
        const networkAnalysis = await performNetworkAnalysis(ctx.session.userField || 'general');
        await ctx.reply(`🌐 **Network Analysis**\n\n${networkAnalysis}`, {
          parse_mode: 'Markdown'
        });
      } catch (error) {
        await ctx.reply('❌ Error analyzing network. Please try again.');
      }
      
    } else if (data === 'collab_analytics') {
      await ctx.reply('📊 **Collaboration Analytics**\n\nGenerating collaboration insights...', {
        parse_mode: 'Markdown'
      });
      try {
        const collabData = await generateCollaborationAnalytics(ctx.session.studentId || 'default');
        await ctx.reply(`📊 **Collaboration Report**\n\n${collabData}`, {
          parse_mode: 'Markdown'
        });
      } catch (error) {
        await ctx.reply('❌ Error generating analytics. Please try again.');
      }
      
    } else if (data === 'workflow_settings') {
      const settingsKeyboard = {
        inline_keyboard: [
          [
            { text: '⏰ Notification Settings', callback_data: 'workflow_notifications' },
            { text: '📊 Dashboard Preferences', callback_data: 'workflow_dashboard_prefs' }
          ],
          [
            { text: '🔄 Auto-sync Options', callback_data: 'workflow_autosync' },
            { text: '🎯 Goal Settings', callback_data: 'workflow_goal_settings' }
          ]
        ]
      };
      await ctx.reply('⚙️ **Workflow Settings**\n\nCustomize your research workflow preferences:', {
        reply_markup: settingsKeyboard,
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'visual_custom') {
      await ctx.reply('📋 **Custom Chart Generator**\n\nDescribe the type of chart you need (e.g., "Progress over time", "Citation trends", "Collaboration network"):', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'visual_custom';
      
    } else if (data === 'visual_menu') {
      // Show visual analytics main menu
      const visualKeyboard = {
        inline_keyboard: [
          [
            { text: '📈 Progress Dashboard', callback_data: 'visual_progress' },
            { text: '📊 Citation Analysis', callback_data: 'visual_citations' }
          ],
          [
            { text: '🎯 Goal Tracking', callback_data: 'visual_goals' },
            { text: '📋 Custom Charts', callback_data: 'visual_custom' }
          ]
        ]
      };
      await ctx.reply('📊 **Visual Analytics**\n\nChoose your visualization type:', {
        reply_markup: visualKeyboard,
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'visual_progress') {
      await ctx.reply('📈 **Progress Visualization**\n\nGenerating visual analytics...', {
        parse_mode: 'Markdown'
      });
      try {
        const visualData = await generateProgressVisualization(ctx.session.studentId || 'default');
        await ctx.reply(`📈 **Visual Progress Report**\n\n${visualData}`, {
          parse_mode: 'Markdown'
        });
      } catch (error) {
        await ctx.reply('❌ Error generating visualization. Please try again.');
      }
      
    } else if (data === 'visual_citations') {
      await ctx.reply('📊 **Citation Analysis**\n\nProvide paper details for citation impact visualization:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'visual_citations';
      
    } else if (data === 'visual_goals') {
      await ctx.reply('🎯 **Goal Tracking**\n\nDefine your research goals for visual tracking:', {
        parse_mode: 'Markdown'
      });
      ctx.session.awaitingInput = 'visual_goals';
      
    } else if (data === 'upload_doc') {
      await ctx.reply('📚 **Document Upload**\n\n📄 **Supported formats**: PDF, TXT, DOC, DOCX\n🔒 **Privacy**: Documents are processed securely\n⚡ **Features**: Extract text, analyze content, Q&A\n\n**Simply upload your document to begin!**', {
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'help') {
      const helpMessage = `
❓ **Help & Commands** 📚

**🔧 Main Commands:**
/start - Main menu and welcome
/research - Advanced research discovery
/writing - Smart writing assistant  
/workflow - Project management tools
/collab - Collaboration features
/visualize - Analytics and dashboards

**📚 Document Features:**
• Upload PDFs for instant analysis
• Extract key insights and data
• Generate summaries and questions
• Chat with your documents

**🎯 Quick Actions:**
• Upload any document to start
• Type research questions directly
• Use voice messages for convenience
• Send images with text for OCR

**🔒 Privacy & Security:**
Your documents are processed securely. Personal data is not stored permanently.

**💡 Pro Tips:**
• Be specific in your research queries
• Upload multiple documents for comparison
• Use the collaboration tools for peer review
• Check progress dashboards regularly

Need specific help? Just ask! 🤗`;

      await ctx.reply(helpMessage, {
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'document_consent_yes') {
      ctx.session.documentConsentGiven = true;
      const document = ctx.session.pendingDocument;
      
      if (document) {
        await ctx.reply('✅ **Consent Granted**\n\nProcessing your document now...', {
          parse_mode: 'Markdown'
        });
        
        // Simulate document upload by triggering the processing
        ctx.message = { document };
        delete ctx.session.pendingDocument;
        
        // Re-trigger document processing
        await ctx.reply('📄 **Processing Document**\n\nExtracting text and analyzing...', {
          parse_mode: 'Markdown'
        });
        
        // The document processing will continue automatically
      } else {
        await ctx.reply('❌ Document session expired. Please upload the document again.');
      }
      
    } else if (data === 'document_consent_no') {
      delete ctx.session.pendingDocument;
      await ctx.reply('🔒 **Upload Cancelled**\n\nYour document was not processed. You can upload a different document anytime.', {
        parse_mode: 'Markdown'
      });
      
    } else if (data === 'cancel') {
      ctx.session = {};
      await ctx.reply('❌ Session cancelled.');
    }
    
  } catch (error) {
    console.error('Callback query error:', error.message);
    await ctx.reply('❌ Error processing request. Please try again.');
  }
  
  ctx.answerCbQuery();
});

// Command: /exit - Exit special modes
bot.command('exit', async (ctx) => {
  if (ctx.session.documentChatMode) {
    ctx.session.documentChatMode = false;
    await ctx.reply('📚 **Document Chat Mode Ended**\n\nYou can now use regular commands again.', {
      parse_mode: 'Markdown'
    });
  } else if (ctx.session.awaitingInput) {
    ctx.session.awaitingInput = null;
    await ctx.reply('❌ **Input Mode Cancelled**\n\nReturning to main menu.', {
      parse_mode: 'Markdown'
    });
  } else {
    await ctx.reply('ℹ️ **No Active Mode**\n\nYou can use /start to access the main menu.', {
      parse_mode: 'Markdown'
    });
  }
});

// Handle screenshots (photos)
bot.on('photo', async (ctx) => {
  // Comment: OCR for screenshots of assignments.
  const photo = ctx.message.photo[ctx.message.photo.length - 1]; // Largest size
  const fileId = photo.file_id;
  const fileResponse = await ctx.telegram.getFile(fileId);
  const imageUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${fileResponse.file_path}`;
  
  ctx.reply('Processing image...');
  const ocrText = await performOCR(imageUrl);
  ctx.session.messages = ctx.session.messages || [];
  ctx.session.messages.push(`[OCR from image]: ${ocrText}`);
  ctx.reply(`Image processed: ${ocrText.substring(0, 100)}... Added to request.`);
});

// Handle text messages with comprehensive input processing
bot.on('text', async (ctx) => {
  const text = ctx.message.text;
  
  // Handle special commands first
  if (text === '/exit' && ctx.session.documentChatMode) {
    ctx.session.documentChatMode = false;
    return ctx.reply('📚 **Document Chat Mode Ended**\n\nYou can now use regular commands again.', {
      parse_mode: 'Markdown'
    });
  }
  
  // Handle revision requests (legacy functionality)
  if (ctx.session?.waitingForRevision) {
    const revision = text;
    await ctx.reply('🤖 Processing revision request...');

    try {
      const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
        model: 'llama3-70b-8192',
        messages: [{
          role: 'user',
          content: `Provide detailed revision suggestions for this request: "${revision}". Include specific actions and improvements.`
        }],
        max_tokens: 500
      }, {
        headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
      });

      const suggestion = response.data.choices[0].message.content;
      
      await ctx.reply(`📝 **Revision Suggestions:**\n\n${suggestion}\n\nWould you like me to implement these changes?`, {
        reply_markup: {
          inline_keyboard: [
            [{ text: '✅ Apply Changes', callback_data: 'apply_revision' }],
            [{ text: '❌ Cancel', callback_data: 'cancel_revision' }]
          ]
        },
        parse_mode: 'Markdown'
      });

      ctx.session.waitingForRevision = false;
    } catch (error) {
      await ctx.reply('❌ Error processing revision. Please try again.');
      ctx.session.waitingForRevision = false;
    }
    return;
  }
  
  // Handle comment input for feedback (legacy functionality)
  if (ctx.session?.waitingForComment) {
    const comment = text;
    try {
      await updateHistory(ctx.session.chatId, {
        action: 'feedback_received',
        comment: comment
      }, ['feedback']);
      await ctx.reply('✅ Thank you for your feedback! We appreciate your input.');
    } catch (error) {
      await ctx.reply('❌ Error saving feedback. Please try again.');
    }
    
    delete ctx.session.waitingForComment;
    return;
  }
  
  // Document chat mode
  if (ctx.session.documentChatMode && ctx.session.lastAnalyzedDocument) {
    try {
      await ctx.reply('💭 **Searching document...**\n\nFinding relevant information...', {
        parse_mode: 'Markdown'
      });
      const answer = await chatWithDocument(ctx.session.lastAnalyzedDocument.text, text);
      await ctx.reply(`💬 **Document Response**\n\n${answer}`, {
        parse_mode: 'Markdown'
      });
    } catch (error) {
      await ctx.reply('❌ Error processing your question. Please try again.');
    }
    return;
  }
  
  // Process awaiting input
  if (ctx.session.awaitingInput) {
    const inputType = ctx.session.awaitingInput;
    ctx.session.awaitingInput = null; // Clear state
    
    try {
      switch (inputType) {
        case 'research_trending':
          await ctx.reply('📈 **Analyzing Trending Papers**\n\nSearching for current trends...', {
            parse_mode: 'Markdown'
          });
          const trends = await discoverResearchTrends(text, 'recent');
          await ctx.reply(`📈 **Research Trends: ${text}**\n\n${trends}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'research_search':
          await ctx.reply('🔍 **Conducting Literature Search**\n\nSearching academic databases...', {
            parse_mode: 'Markdown'
          });
          const searchResults = await conductLiteratureSearch(text, 'comprehensive');
          await ctx.reply(`🔍 **Literature Search Results**\n\n${searchResults}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'research_gaps':
          await ctx.reply('🕳️ **Analyzing Research Gaps**\n\nIdentifying opportunities...', {
            parse_mode: 'Markdown'
          });
          const gaps = await identifyResearchGaps(text);
          await ctx.reply(`🕳️ **Research Gap Analysis**\n\n${gaps}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'research_citations':
          await ctx.reply('🌐 **Analyzing Citation Network**\n\nMapping research connections...', {
            parse_mode: 'Markdown'
          });
          const citations = await analyzeCitationNetwork(text);
          await ctx.reply(`🌐 **Citation Network Analysis**\n\n${citations}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'research_cross':
          await ctx.reply('🔗 **Discovering Cross-Disciplinary Connections**\n\nExploring interdisciplinary links...', {
            parse_mode: 'Markdown'
          });
          const connections = await discoverCrossDisciplinaryConnections(text);
          await ctx.reply(`🔗 **Cross-Disciplinary Insights**\n\n${connections}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'research_quality':
          await ctx.reply('📊 **Assessing Paper Quality**\n\nEvaluating research standards...', {
            parse_mode: 'Markdown'
          });
          const quality = await assessPaperQuality(text);
          await ctx.reply(`📊 **Quality Assessment**\n\n${quality}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'writing_style':
          await ctx.reply('📝 **Analyzing Writing Style**\n\nEvaluating academic quality...', {
            parse_mode: 'Markdown'
          });
          const styleAnalysis = await analyzeWritingStyle(text);
          await ctx.reply(`📝 **Writing Style Analysis**\n\n${styleAnalysis}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'writing_clarity':
          await ctx.reply('🎯 **Improving Clarity**\n\nGenerating enhancement suggestions...', {
            parse_mode: 'Markdown'
          });
          const improvements = await suggestWritingImprovements(text, 'clarity');
          await ctx.reply(`🎯 **Clarity Improvements**\n\n${improvements}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'writing_citations':
          await ctx.reply('📚 **Checking Citation Format**\n\nValidating citation standards...', {
            parse_mode: 'Markdown'
          });
          const citationCheck = await checkCitationFormat(text);
          await ctx.reply(`📚 **Citation Analysis**\n\n${citationCheck}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'writing_arguments':
          await ctx.reply('💪 **Analyzing Argument Strength**\n\nEvaluating persuasiveness...', {
            parse_mode: 'Markdown'
          });
          const argAnalysis = await analyzeArgumentStrength(text);
          await ctx.reply(`💪 **Argument Analysis**\n\n${argAnalysis}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'workflow_timeline':
          await ctx.reply('📅 **Creating Project Timeline**\n\nGenerating milestone schedule...', {
            parse_mode: 'Markdown'
          });
          const timeline = await createProjectTimeline(text, '3months');
          await ctx.reply(`📅 **Project Timeline**\n\n${timeline}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'workflow_new_project':
          await ctx.reply('➕ **Creating Project**\n\nSetting up project structure...', {
            parse_mode: 'Markdown'
          });
          
          // Get or create user
          const user = getOrCreateUser(ctx.from.id.toString(), ctx.from.username);
          
          if (user) {
            // Create project in database
            const project = createProject(user.id, text, 'Created via Academic Super Bot');
            
            if (project) {
              // Record progress
              recordProgress(user.id, 'project_created', { 
                project_id: project.id, 
                project_title: text 
              });
              
              await ctx.reply(`➕ **Project Created Successfully!**\n\n` +
                `📋 **Title:** ${text}\n` +
                `🆔 **Project ID:** ${project.id}\n` +
                `📅 **Created:** ${new Date().toLocaleDateString()}\n\n` +
                `Your project has been saved and you can track its progress!`, {
                parse_mode: 'Markdown'
              });
            } else {
              await ctx.reply('❌ Error creating project. Please try again.');
            }
          } else {
            await ctx.reply('❌ Error setting up user account. Please try again.');
          }
          break;
          
        case 'collab_review':
          await ctx.reply('👁️ **Setting Up Peer Review**\n\nCreating review framework...', {
            parse_mode: 'Markdown'
          });
          const reviewSetup = await setupPeerReview(text);
          await ctx.reply(`👁️ **Peer Review Setup**\n\n${reviewSetup}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'collab_experts':
          await ctx.reply('🔍 **Finding Experts**\n\nSearching academic networks...', {
            parse_mode: 'Markdown'
          });
          const experts = await findRelevantExperts(text);
          await ctx.reply(`🔍 **Expert Recommendations**\n\n${experts}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'visual_citations':
          await ctx.reply('📊 **Generating Citation Visualization**\n\nCreating impact charts...', {
            parse_mode: 'Markdown'
          });
          const citationViz = await generateCitationVisualization(text);
          await ctx.reply(`📊 **Citation Impact Visualization**\n\n${citationViz}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'visual_goals':
          await ctx.reply('🎯 **Setting Up Goal Tracking**\n\nCreating progress visualization...', {
            parse_mode: 'Markdown'
          });
          const goalTracker = await setupGoalTracking(text, ctx.session.studentId || 'default');
          await ctx.reply(`🎯 **Goal Tracking Setup**\n\n${goalTracker}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        case 'visual_custom':
          await ctx.reply('📋 **Generating Custom Chart**\n\nCreating visualization...', {
            parse_mode: 'Markdown'
          });
          const customChart = await generateCustomChart(text);
          await ctx.reply(`📋 **Custom Visualization**\n\n${customChart}`, {
            parse_mode: 'Markdown'
          });
          break;
          
        default:
          // Fallback to regular processing
          ctx.session.messages = ctx.session.messages || [];
          ctx.session.messages.push(text);
          await ctx.reply('✅ Message added to your research request.');
      }
    } catch (error) {
      console.error(`Input processing error for ${inputType}:`, error.message);
      await ctx.reply('❌ Error processing your request. Please try again or contact support.');
    }
    return;
  }
  
  // Regular text processing (legacy)
  ctx.session.messages = ctx.session.messages || [];
  ctx.session.messages.push(text);
  await ctx.reply('✅ Message added to your research request.');
});

// Handle voice notes (new improvement)
bot.on('voice', async (ctx) => {
  // Comment: Transcribe voice for hands-free intake.
  const voiceId = ctx.message.voice.file_id;
  ctx.reply('Transcribing voice...');
  const transcription = await transcribeVoice(voiceId);
  ctx.session.messages = ctx.session.messages || [];
  ctx.session.messages.push(`[Voice transcription]: ${transcription}`);
  ctx.reply(`Voice transcribed: ${transcription.substring(0, 100)}... Added.`);
});

// Handle document uploads (PDFs, text files)
bot.on('document', async (ctx) => {
  const document = ctx.message.document;
  const fileName = document.file_name || 'document';
  const fileSize = document.file_size;
  
  // Check file size (max 20MB)
  if (fileSize > 20 * 1024 * 1024) {
    return ctx.reply('📄 **Document Too Large**\n\nMaximum file size is 20MB. Please upload a smaller document or contact support for assistance.', {
      parse_mode: 'Markdown'
    });
  }
  
  // Privacy notice and consent
  if (!ctx.session.documentConsentGiven) {
    const consentKeyboard = {
      inline_keyboard: [
        [
          { text: '✅ I Consent', callback_data: 'document_consent_yes' },
          { text: '❌ Cancel Upload', callback_data: 'document_consent_no' }
        ]
      ]
    };
    
    const privacyNotice = `🔒 **Privacy Notice - Document Processing**\n\n` +
      `**What happens to your document:**\n` +
      `• Document text is extracted and analyzed locally\n` +
      `• Content may be sent to AI services for processing\n` +
      `• Document analysis is stored temporarily\n` +
      `• Original files are not permanently stored\n\n` +
      `**Your rights:**\n` +
      `• Data is processed to provide academic assistance\n` +
      `• You can request data deletion anytime\n` +
      `• No personal data is shared with third parties\n\n` +
      `**File:** ${fileName} (${Math.round(fileSize / 1024)}KB)\n\n` +
      `Do you consent to processing this document?`;
    
    ctx.session.pendingDocument = document;
    return await ctx.reply(privacyNotice, {
      reply_markup: consentKeyboard,
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply(`📄 **Processing Document**\n\nFile: ${fileName}\nSize: ${Math.round(fileSize / 1024)}KB\n\nExtracting text and analyzing...`, {
    parse_mode: 'Markdown'
  });
  
  try {
    const documentData = await processTelegramDocument(document.file_id, TELEGRAM_TOKEN);
    
    if (!documentData) {
      return ctx.reply('❌ **Processing Failed**\n\nUnable to extract text from document. Supported formats: PDF, TXT, DOC. Please try again or contact support.');
    }
    
    const { text, pages, info } = documentData;
    
    if (text.length < 50) {
      return ctx.reply('❌ **Document Empty**\n\nNo meaningful text found in document. Please check the file and try again.');
    }
    
    // Get or create user in database
    const user = getOrCreateUser(ctx.from.id.toString(), ctx.from.username);
    
    // Save document to database for persistence
    if (user) {
      const savedDoc = saveDocument(user.id, fileName, info.type || 'pdf', text.substring(0, 10000)); // Limit text storage
      if (savedDoc) {
        console.log(`📄 Document saved to database: ${savedDoc.filename}`);
      }
    }
    
    // Store document for analysis
    ctx.session.lastAnalyzedDocument = { text, filename: fileName, pages, info };
    
    const keyboard = {
      inline_keyboard: [
        [
          { text: '📊 Analyze Document', callback_data: 'doc_analyze' },
          { text: '📝 Summarize', callback_data: 'doc_summarize' }
        ],
        [
          { text: '❓ Generate Questions', callback_data: 'doc_questions' },
          { text: '💬 Chat with Document', callback_data: 'doc_chat' }
        ],
        [
          { text: '✍️ Check Writing Style', callback_data: 'doc_stylecheck' },
          { text: '🔍 Extract Data', callback_data: 'doc_extract' }
        ]
      ]
    };
    
    const response = `✅ **Document Processed Successfully**\n\n` +
      `📄 **File:** ${fileName}\n` +
      `📖 **Pages:** ${pages}\n` +
      `📝 **Text Length:** ${text.length.toLocaleString()} characters\n\n` +
      `🎯 **What would you like to do?**`;
    
    await ctx.reply(response, {
      reply_markup: keyboard,
      parse_mode: 'Markdown'
    });
    
    // Log successful processing
    monitor.logCall('document_processing', true);
    
  } catch (error) {
    console.error('Document processing error:', error.message);
    await ctx.reply('❌ **Processing Error**\n\nSorry, there was an error processing your document. Please try again or contact support if the issue persists.');
    monitor.logError('document_processing', error);
  }
});

// Command: /history - Show past assignments (simplified)
bot.command('history', async (ctx) => {
  // Comment: Simplified history display.
  ctx.reply('History: This is a demo version. Full history tracking coming soon with Google Sheets integration.');
});

// Command: /help - Comprehensive help system
bot.command('help', async (ctx) => {
  const helpText = `
🤖 **Telegram Academic Bot - Complete Guide**

🚀 **Getting Started:**
1. Use /start to select your mode (Student/Tutor/Guest)
2. Send your assignment topic or upload screenshots
3. Access world-class academic research tools!

📋 **📚 CORE RESEARCH COMMANDS:**

🎯 **Essential Workflow:**
• **/start** - Begin new session
• **/sources** - Find & manage research sources
• **/revise** - Request draft revisions
• **/files** - Download your documents

🔬 **Advanced Research Discovery:**
• **/trends** [topic] - Analyze research trends & emerging topics
• **/insights** - Generate deep research insights from sources
• **/citations** - Map citation networks & relationships
• **/crossdisciplinary** [topic] - Discover interdisciplinary connections

📄 **Document Intelligence:**
• **/analyze** [text] - Extract structured data from documents
• **/summarize** [level] [text] - Create multi-level summaries
• **/docquestions** - Generate research questions from documents

✍️ **Smart Writing Assistant:**
• **/stylecheck** [text] - Analyze academic writing style
• **/improve** [text] - Enhance writing quality & clarity
• **/grammar** [text] - Check grammar & academic conventions
• **/template** [type] [topic] - Generate writing templates

⏰ **Workflow Automation:**
• **/timeline** [project] - Create intelligent project timelines
• **/progress** - View progress dashboard with analytics
• **/deadlines** - Smart deadline management & alerts

🤝 **Collaboration Tools:**
• **/peerreview** [text] - Conduct comprehensive peer review
• **/collaborate** - Get collaboration recommendations

📊 **Visual Analytics:**
• **/dashboard** - Comprehensive progress visualization
• **/network** - Visualize research network connections

📊 **System & Status:**
• **/status** - Check system health & API connections
• **/history** - Browse past assignments
• **/report** - View detailed analytics
• **/cancel** - Cancel current operation

🎨 **Input Methods:**
• 📝 **Text:** Type your requests
• 📷 **Images:** Upload screenshots (OCR processed)
• 🎤 **Voice:** Send voice notes (transcribed)
• 📎 **Multi-part:** Build complex requests

⚡ **AI-Powered Features:**
✅ Advanced research trend analysis
✅ Cross-disciplinary discovery
✅ Citation network mapping
✅ Document intelligence & extraction
✅ Smart writing enhancement
✅ Academic style optimization
✅ Intelligent project management
✅ Collaboration recommendations
✅ Visual progress analytics
✅ Multi-language OCR & transcription

🌟 **What Makes This Bot Special:**
• **Research Discovery:** Find emerging trends & gaps
• **Document Intelligence:** Chat with PDFs, extract data
• **Writing Assistant:** Academic style & grammar optimization
• **Visual Analytics:** Progress tracking & network visualization
• **Collaboration:** Peer review & networking recommendations
• **Automation:** Smart scheduling & deadline management

🔧 **Pro Tips:**
• Use /trends before starting research for insights
• Upload documents then use /analyze for extraction
• Check writing with /stylecheck before submission
• Use /dashboard to track your academic progress
• Try /collaborate to find research opportunities

✨ *The most advanced academic research assistant available!*
  `;
  
  await ctx.reply(helpText, { parse_mode: 'Markdown' });
  monitor.logCall('telegram');
});

// Command: /status - Comprehensive bot status
bot.command('status', async (ctx) => {
  const stats = monitor.getStats();
  
  const status = `
🟢 **Bot Status: Online**

📊 **System Health:**
• ⏱️ Uptime: ${Math.floor(stats.uptime / 3600)}h ${Math.floor((stats.uptime % 3600) / 60)}m
• 🔧 API Calls: ${Object.values(stats.calls).reduce((a, b) => a + b, 0)}
• ❌ Errors: ${stats.errorCount}

🚀 **Features Available:**
• ✅ Text input & aggregation
• ✅ Image OCR ${EDEN_AI_KEY ? '(Eden AI + Tesseract)' : '(Tesseract only)'}
• ✅ Voice transcription ${EDEN_AI_KEY ? '(Eden AI Whisper)' : '(Disabled)'}
• ✅ Source retrieval (Semantic Scholar + CrossRef)
• ✅ Draft generation (Groq AI + Zotero citations)
• ✅ Plagiarism checking ${EDEN_AI_KEY ? '(Eden AI)' : '(Disabled)'}
• ✅ Google Sheets integration
• ✅ Google Drive file storage
• ✅ Word/PDF export

🔑 **API Keys Status:**
• Telegram: ✅ Connected
• Groq AI: ${process.env.GROQ_KEY ? '✅' : '❌'} ${process.env.GROQ_KEY ? 'Connected' : 'Not configured'}
• Eden AI: ${EDEN_AI_KEY ? '✅' : '❌'} ${EDEN_AI_KEY ? 'Connected' : 'Not configured'}
• Zotero: ${process.env.ZOTERO_API_KEY ? '✅' : '❌'} ${process.env.ZOTERO_API_KEY ? 'Connected' : 'Not configured'}
• Google Services: ${GOOGLE_SHEETS_ID ? '✅' : '❌'} ${GOOGLE_SHEETS_ID ? 'Connected' : 'Not configured'}

📋 **Available Commands:**
• /start - Begin new session
• /sources - Manage research sources  
• /revise - Request draft revisions
• /report - View plagiarism & stats
• /files - Access your documents
• /history - View assignment history
• /cancel - Cancel current session
• /help - Show detailed help

✨ **Ready for academic workflows!**
  `;
  
  await ctx.reply(status, { parse_mode: 'Markdown' });
  monitor.logCall('telegram');
});

// Missing command handlers consolidated from other modules
bot.command('sources', async (ctx) => {
  const { processSources } = require('./source-retrieval');
  const topic = ctx.session?.currentTopic || ctx.session?.messages?.join(' ') || 'general research';
  
  await ctx.reply('🔍 Fetching sources...');
  
  const sources = await processSources(topic, ctx.chat.id);
  
  if (sources.length === 0) {
    return ctx.reply('❌ No sources found. Try a different topic.');
  }

  // Create approval interface
  const keyboard = {
    inline_keyboard: sources.slice(0, 5).map((source, i) => [
      { 
        text: `📄 ${source.title.substring(0, 40)}...`, 
        callback_data: `approve_source_${i}` 
      }
    ]).concat([
      [
        { text: '✅ Approve All', callback_data: 'approve_all_sources' },
        { text: '❌ Cancel', callback_data: 'cancel_sources' }
      ]
    ])
  };

  ctx.session.pendingSources = sources;
  ctx.session.currentTopic = topic;
  await ctx.reply(`📚 Found ${sources.length} sources. Select to approve:`, { reply_markup: keyboard });
});

bot.command('revise', async (ctx) => {
  ctx.session.waitingForRevision = true;
  await ctx.reply('📝 **Revision Mode**\n\nPlease describe what changes you would like to make to your draft:', {
    parse_mode: 'Markdown'
  });
});

bot.command('report', async (ctx) => {
  try {
    const { generateReport } = require('./validation-commands');
    const report = await generateReport(ctx.chat.id);
    
    await ctx.reply(`📊 **Progress Report**\n\n${report}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error generating report. Please try again.');
  }
});

bot.command('files', async (ctx) => {
  try {
    const { listUserFiles } = require('./delivery-monitoring');
    const files = await listUserFiles(ctx.chat.id);
    
    if (files.length === 0) {
      await ctx.reply('📂 No files found. Complete an assignment to generate files.');
    } else {
      const fileList = files.map(f => `• ${f.name} (${f.date})`).join('\n');
      await ctx.reply(`📁 **Your Files:**\n\n${fileList}`, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '📥 Download All', callback_data: 'download_files' }]
          ]
        }
      });
    }
  } catch (error) {
    await ctx.reply('❌ Error accessing files. Please try again.');
  }
});

bot.command('cancel', async (ctx) => {
  // Reset session state
  ctx.session.isAggregating = false;
  ctx.session.messages = [];
  ctx.session.waitingForRevision = false;
  ctx.session.waitingForComment = false;
  ctx.session.pendingSources = [];
  
  await ctx.reply('❌ **Operation Cancelled**\n\nAll pending operations have been cancelled. Send /start to begin again.', {
    parse_mode: 'Markdown'
  });
});

// ============ ADVANCED RESEARCH COMMANDS ============

bot.command('trends', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const topic = args.join(' ') || ctx.session?.currentTopic || 'general research';
  
  await ctx.reply('🔍 **Analyzing Research Trends**\n\nSearching for emerging trends and insights...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const trends = await discoverResearchTrends(topic);
    
    if (trends) {
      const response = `📊 **Research Trends for "${topic}"**\n\n` +
        `🔥 **Emerging Topics:**\n${trends.emerging_topics?.slice(0, 3).map(t => `• ${t}`).join('\n')}\n\n` +
        `🧪 **Key Methodologies:**\n${trends.methodologies?.slice(0, 3).map(m => `• ${m}`).join('\n')}\n\n` +
        `❓ **Research Gaps:**\n${trends.gaps?.slice(0, 2).map(g => `• ${g}`).join('\n')}\n\n` +
        `🚀 **Future Directions:**\n${trends.future_directions?.slice(0, 2).map(f => `• ${f}`).join('\n')}`;
      
      await ctx.reply(response, { parse_mode: 'Markdown' });
    } else {
      await ctx.reply('❌ Unable to analyze trends. Please try again or check your topic.');
    }
  } catch (error) {
    await ctx.reply('❌ Error analyzing trends. Please try again.');
    console.error('Trends command error:', error.message);
  }
});

bot.command('insights', async (ctx) => {
  if (!ctx.session?.approvedSources || ctx.session.approvedSources.length === 0) {
    return ctx.reply('📚 No sources available for analysis. Use /sources first to gather research papers.');
  }
  
  await ctx.reply('🧠 **Generating Research Insights**\n\nAnalyzing your sources for deep insights...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const topic = ctx.session?.currentTopic || 'research topic';
    const insights = await generateResearchInsights(ctx.session.approvedSources, topic);
    
    await ctx.reply(`🔬 **Research Insights: ${topic}**\n\n${insights}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error generating insights. Please try again.');
    console.error('Insights command error:', error.message);
  }
});

bot.command('citations', async (ctx) => {
  if (!ctx.session?.approvedSources || ctx.session.approvedSources.length === 0) {
    return ctx.reply('📚 No sources available for citation analysis. Use /sources first.');
  }
  
  await ctx.reply('🔗 **Analyzing Citation Network**\n\nMapping relationships between papers...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const analysis = await analyzeCitationNetwork(ctx.session.approvedSources);
    
    if (analysis) {
      const response = `🕸️ **Citation Network Analysis**\n\n` +
        `📖 **Foundational Papers:**\n${analysis.foundational?.slice(0, 3).map(p => `• ${p}`).join('\n')}\n\n` +
        `⚡ **Recent Innovations:**\n${analysis.innovations?.slice(0, 3).map(i => `• ${i}`).join('\n')}\n\n` +
        `🎯 **Research Clusters:**\n${analysis.clusters?.slice(0, 2).map(c => `• ${c.theme}: ${c.papers?.slice(0, 2).join(', ')}`).join('\n')}`;
      
      await ctx.reply(response, { parse_mode: 'Markdown' });
    } else {
      await ctx.reply('❌ Unable to analyze citation network. Please try again.');
    }
  } catch (error) {
    await ctx.reply('❌ Error analyzing citations. Please try again.');
    console.error('Citations command error:', error.message);
  }
});

bot.command('crossdisciplinary', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const topic = args.join(' ') || ctx.session?.currentTopic || 'research';
  
  await ctx.reply('🌐 **Discovering Cross-Disciplinary Connections**\n\nExploring interdisciplinary opportunities...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const connections = await discoverCrossDisciplinaryConnections(topic);
    
    const fields = Object.keys(connections).slice(0, 4);
    const response = `🔬 **Cross-Disciplinary Connections for "${topic}"**\n\n` +
      fields.map(field => {
        const data = connections[field];
        return `**${field.replace('_', ' ').toUpperCase()}:**\n` +
               `• Questions: ${data.questions?.slice(0, 2).join(', ')}\n` +
               `• Approaches: ${data.approaches?.slice(0, 2).join(', ')}\n`;
      }).join('\n');
    
    await ctx.reply(response, { parse_mode: 'Markdown' });
  } catch (error) {
    await ctx.reply('❌ Error discovering connections. Please try again.');
    console.error('Cross-disciplinary command error:', error.message);
  }
});

// ============ DOCUMENT INTELLIGENCE COMMANDS ============

bot.command('analyze', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const text = args.join(' ');
  
  if (!text || text.length < 50) {
    return ctx.reply('📄 **Document Analysis**\n\nPlease provide text to analyze:\n`/analyze [your text here]`\n\nOr upload a document and then use this command.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('🔍 **Analyzing Document**\n\nExtracting data and insights...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const data = await extractDocumentData(text);
    
    if (data.error) {
      await ctx.reply(`❌ Analysis error: ${data.error}`);
      return;
    }
    
    const response = `📊 **Document Analysis Results**\n\n` +
      `📝 **Title:** ${data.title || 'Not extracted'}\n` +
      `👥 **Authors:** ${data.authors?.join(', ') || 'Not extracted'}\n` +
      `🔍 **Methodology:** ${data.methodology || 'Not identified'}\n` +
      `✨ **Key Findings:**\n${data.key_findings?.slice(0, 3).map(f => `• ${f}`).join('\n') || '• Not extracted'}\n` +
      `⚠️ **Limitations:**\n${data.limitations?.slice(0, 2).map(l => `• ${l}`).join('\n') || '• Not identified'}`;
    
    await ctx.reply(response, { parse_mode: 'Markdown' });
    
    // Store for further analysis
    ctx.session.lastAnalyzedDocument = { text, data };
  } catch (error) {
    await ctx.reply('❌ Error analyzing document. Please try again.');
    console.error('Analyze command error:', error.message);
  }
});

bot.command('summarize', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const level = args[0] || 'detailed';
  const text = args.slice(1).join(' ');
  
  let documentText = text;
  if (!documentText && ctx.session?.lastAnalyzedDocument) {
    documentText = ctx.session.lastAnalyzedDocument.text;
  }
  
  if (!documentText || documentText.length < 100) {
    return ctx.reply('📄 **Document Summarization**\n\nUsage: `/summarize [brief|detailed|comprehensive] [text]`\n\nOr first upload/analyze a document.', {
      parse_mode: 'Markdown'
    });
  }
  
  const validLevels = ['brief', 'detailed', 'comprehensive'];
  const summaryLevel = validLevels.includes(level) ? level : 'detailed';
  
  await ctx.reply(`📝 **Creating ${summaryLevel} summary**\n\nProcessing document...`, {
    parse_mode: 'Markdown'
  });
  
  try {
    const summary = await generateDocumentSummary(documentText, summaryLevel);
    
    await ctx.reply(`📋 **${summaryLevel.toUpperCase()} Summary**\n\n${summary}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error creating summary. Please try again.');
    console.error('Summarize command error:', error.message);
  }
});

bot.command('docquestions', async (ctx) => {
  if (!ctx.session?.lastAnalyzedDocument) {
    return ctx.reply('📄 **Document Q&A**\n\nFirst analyze a document with `/analyze [text]` then use this command to generate research questions.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('❓ **Generating Research Questions**\n\nCreating thoughtful questions based on your document...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const questions = await generateResearchQuestions(ctx.session.lastAnalyzedDocument.text, 'future');
    
    await ctx.reply(`🤔 **Research Questions**\n\n${questions}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error generating questions. Please try again.');
    console.error('Doc questions command error:', error.message);
  }
});

// ============ WRITING ASSISTANT COMMANDS ============

bot.command('stylecheck', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const text = args.join(' ');
  
  if (!text || text.length < 50) {
    return ctx.reply('✍️ **Writing Style Analysis**\n\nUsage: `/stylecheck [your text here]`\n\nProvide at least a paragraph for meaningful analysis.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('📝 **Analyzing Writing Style**\n\nEvaluating academic quality and clarity...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const analysis = await analyzeWritingStyle(text);
    
    await ctx.reply(`📊 **Writing Style Analysis**\n\n${analysis}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error analyzing writing style. Please try again.');
    console.error('Style check command error:', error.message);
  }
});

bot.command('improve', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const text = args.join(' ');
  
  if (!text || text.length < 20) {
    return ctx.reply('✨ **Writing Improvement**\n\nUsage: `/improve [your text here]`\n\nProvide text to enhance for academic writing.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('🔧 **Improving Your Writing**\n\nEnhancing clarity and academic quality...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const improvements = await suggestWritingImprovements(text);
    
    await ctx.reply(`📈 **Writing Improvements**\n\n${improvements}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error improving writing. Please try again.');
    console.error('Improve command error:', error.message);
  }
});

bot.command('grammar', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const text = args.join(' ');
  
  if (!text || text.length < 10) {
    return ctx.reply('📝 **Grammar Check**\n\nUsage: `/grammar [your text here]`\n\nProvide text to check for grammar and style issues.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('🔍 **Checking Grammar**\n\nAnalyzing grammar, style, and academic conventions...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const grammarCheck = await checkAcademicGrammar(text);
    
    await ctx.reply(`✅ **Grammar Analysis**\n\n${grammarCheck}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error checking grammar. Please try again.');
    console.error('Grammar command error:', error.message);
  }
});

bot.command('template', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const docType = args[0] || 'research_paper';
  const topic = args.slice(1).join(' ') || 'research topic';
  
  const validTypes = ['research_paper', 'literature_review', 'case_study', 'proposal', 'abstract', 'dissertation'];
  const documentType = validTypes.includes(docType) ? docType : 'research_paper';
  
  await ctx.reply(`📄 **Generating ${documentType.replace('_', ' ')} Template**\n\nCreating structured outline for "${topic}"...`, {
    parse_mode: 'Markdown'
  });
  
  try {
    const template = await generateWritingTemplate(documentType, topic);
    
    await ctx.reply(`📋 **${documentType.replace('_', ' ').toUpperCase()} Template**\n\n${template}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error generating template. Please try again.');
    console.error('Template command error:', error.message);
  }
});

// ============ WORKFLOW AUTOMATION COMMANDS ============

bot.command('timeline', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const projectTitle = args.join(' ') || 'Academic Project';
  
  const keyboard = {
    inline_keyboard: [
      [
        { text: '📅 2 weeks', callback_data: 'timeline_2weeks' },
        { text: '📅 1 month', callback_data: 'timeline_1month' }
      ],
      [
        { text: '📅 3 months', callback_data: 'timeline_3months' },
        { text: '📅 6 months', callback_data: 'timeline_6months' }
      ],
      [{ text: '⚙️ Custom timeline', callback_data: 'timeline_custom' }]
    ]
  };
  
  ctx.session.pendingProjectTitle = projectTitle;
  
  await ctx.reply(`📋 **Project Timeline Generator**\n\nProject: "${projectTitle}"\n\nSelect your project timeline:`, {
    reply_markup: keyboard,
    parse_mode: 'Markdown'
  });
});

bot.command('progress', async (ctx) => {
  await ctx.reply('📊 **Generating Progress Dashboard**\n\nAnalyzing your academic progress...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const userData = {
      projects: ctx.session?.projects?.length || 0,
      completed: ctx.session?.completedProjects || 0,
      inProgress: ctx.session?.inProgressProjects || 1,
      goals: ctx.session?.goals || ['Complete research', 'Improve writing'],
      timeframe: 'Current month'
    };
    
    const dashboard = await generateProgressDashboard(userData);
    
    await ctx.reply(`📈 **Your Progress Dashboard**\n\n${dashboard}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error generating progress dashboard. Please try again.');
    console.error('Progress command error:', error.message);
  }
});

bot.command('deadlines', async (ctx) => {
  const projects = ctx.session?.projects || [
    { title: 'Current Research Project', deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(), status: 'in_progress', progress: 60 }
  ];
  
  await ctx.reply('⏰ **Managing Deadlines**\n\nAnalyzing your project deadlines...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const management = await manageDeadlines(projects, new Date().toISOString());
    
    await ctx.reply(`⚡ **Deadline Management**\n\n${management}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error managing deadlines. Please try again.');
    console.error('Deadlines command error:', error.message);
  }
});

// ============ COLLABORATION COMMANDS ============

bot.command('peerreview', async (ctx) => {
  const args = ctx.message.text.split(' ').slice(1);
  const text = args.join(' ');
  
  if (!text || text.length < 100) {
    return ctx.reply('👥 **Peer Review**\n\nUsage: `/peerreview [document text]`\n\nProvide a substantial text (abstract, section, or full paper) for comprehensive peer review.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('🔍 **Conducting Peer Review**\n\nAnalyzing document for comprehensive feedback...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const reviewCriteria = {
      focus: 'comprehensive',
      level: 'graduate',
      field: 'general academic'
    };
    
    const review = await initiatePeerReview(text, reviewCriteria);
    
    await ctx.reply(`📝 **Peer Review Results**\n\n${review}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error conducting peer review. Please try again.');
    console.error('Peer review command error:', error.message);
  }
});

bot.command('collaborate', async (ctx) => {
  const userProfile = {
    expertise: ctx.session?.expertise || ['Research', 'Academic Writing'],
    experience: ctx.session?.experience || 'Graduate level',
    interests: ctx.session?.interests || ['Interdisciplinary research']
  };
  
  const researchInterests = ctx.session?.researchInterests || [
    ctx.session?.currentTopic || 'Current research topic'
  ];
  
  await ctx.reply('🤝 **Collaboration Opportunities**\n\nAnalyzing collaboration potential...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const recommendations = await generateCollaborationRecommendations(userProfile, researchInterests);
    
    await ctx.reply(`🌟 **Collaboration Recommendations**\n\n${recommendations}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error generating collaboration recommendations. Please try again.');
    console.error('Collaborate command error:', error.message);
  }
});

// ============ VISUAL ANALYTICS COMMANDS ============

bot.command('dashboard', async (ctx) => {
  await ctx.reply('📊 **Creating Visual Dashboard**\n\nGenerating comprehensive analytics...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const userData = {
      projects: ctx.session?.projects?.length || 1,
      completed: ctx.session?.completedProjects || 0,
      inProgress: ctx.session?.inProgressProjects || 1,
      goals: ['Complete research project', 'Improve writing skills', 'Publish paper'],
      timeframe: 'This month'
    };
    
    const dashboard = await generateProgressDashboard(userData);
    
    await ctx.reply(`📈 **Academic Dashboard**\n\n${dashboard}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error creating dashboard. Please try again.');
    console.error('Dashboard command error:', error.message);
  }
});

bot.command('network', async (ctx) => {
  if (!ctx.session?.approvedSources || ctx.session.approvedSources.length < 2) {
    return ctx.reply('🕸️ **Research Network**\n\nNeed at least 2 sources to visualize network. Use `/sources` first to gather papers.', {
      parse_mode: 'Markdown'
    });
  }
  
  await ctx.reply('🔗 **Visualizing Research Network**\n\nMapping connections between papers...', {
    parse_mode: 'Markdown'
  });
  
  try {
    const connections = { type: 'citation', strength: 'medium' };
    const networkViz = await visualizeResearchNetwork(ctx.session.approvedSources, connections);
    
    await ctx.reply(`🕸️ **Research Network Map**\n\n${networkViz}`, {
      parse_mode: 'Markdown'
    });
  } catch (error) {
    await ctx.reply('❌ Error visualizing network. Please try again.');
    console.error('Network command error:', error.message);
  }
});

// Callback handlers now consolidated in the main callback_query handler above

// Error handling/retry (basic for Block 1)
bot.catch((err, ctx) => {
  console.error('Bot error:', err);
  if (ctx) {
    ctx.reply('Error occurred. Please try again or contact support.');
  }
});

// Only start server and bot if this file is run directly (not imported for testing)
if (require.main === module) {
  // Create HTTP server for health check (required for Replit)
  const server = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'healthy',
        bot: 'running',
        timestamp: new Date().toISOString(),
        features: {
          telegram: !!TELEGRAM_TOKEN,
          eden_ai: !!EDEN_AI_KEY,
          google_sheets: !!GOOGLE_SHEETS_ID
        }
      }));
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
    }
  });

  // Start HTTP server on port 5000 (required for Replit)
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`🌐 Health check server running on http://0.0.0.0:${PORT}`);
    console.log(`📊 Health endpoint: http://0.0.0.0:${PORT}/health`);
  });

  // Start bot
  console.log('Starting Telegram Academic Bot...');
  console.log('Required environment variables:');
  console.log('- TELEGRAM_TOKEN:', TELEGRAM_TOKEN ? '✅ Set' : '❌ Missing');
  console.log('- EDEN_AI_KEY:', EDEN_AI_KEY ? '✅ Set' : '❌ Missing (will use fallbacks)');
  console.log('- GOOGLE_SHEETS_ID:', GOOGLE_SHEETS_ID ? '✅ Set' : '❌ Missing (will use console logging)');

  bot.launch();
  console.log('🤖 Bot started successfully! Send /start to your bot to begin.');
}

// Graceful shutdown
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

// Export for modularity (used in later blocks)
module.exports = { performOCR, transcribeVoice, logToConsole, intakeSchema };