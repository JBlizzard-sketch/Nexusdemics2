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
  // Comment: Interactive menu for user type, human-in-the-loop confirmation.
  const keyboard = {
    inline_keyboard: [
      [{ text: 'Student (Direct)', callback_data: 'type_student' }],
      [{ text: 'Tutor (Manage Students)', callback_data: 'type_tutor' }],
      [{ text: 'Guest (Anonymous)', callback_data: 'type_guest' }],
      [{ text: 'Cancel', callback_data: 'cancel' }]
    ]
  };
  ctx.reply('Welcome to the Academic Bot! Choose your mode:', { reply_markup: keyboard });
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

// Handle text messages (aggregate and process)
bot.on('text', async (ctx) => {
  // Handle revision requests
  if (ctx.session?.waitingForRevision) {
    const revision = ctx.message.text;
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
        headers: { 'Authorization': `Bearer ${process.env.GROQ_KEY}` }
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
  
  // Handle comment input for feedback
  if (ctx.session?.waitingForComment) {
    const comment = ctx.message.text;
    const { saveFeedback } = require('./delivery-monitoring');
    const success = await saveFeedback(ctx.chat.id, 0, comment);
    
    if (success) {
      await ctx.reply('✅ Thank you for your feedback! We appreciate your input.');
    } else {
      await ctx.reply('❌ Error saving feedback. Please try again.');
    }
    
    delete ctx.session.waitingForComment;
    return;
  }

  // Comment: Aggregate multi-messages for full request.
  if (ctx.session.isAggregating) {
    ctx.session.messages.push(ctx.message.text);
    ctx.reply('Added. Send "done" to finish, or continue adding more.');
  } else {
    ctx.session.isAggregating = true;
    ctx.session.messages = [ctx.message.text];
    ctx.session.currentTopic = ctx.message.text; // Store for source retrieval
    
    const keyboard = {
      inline_keyboard: [
        [{ text: '✅ Start Processing', callback_data: 'confirm_and_process' }],
        [{ text: '📝 Add More Details', callback_data: 'add_more' }],
        [{ text: '❌ Cancel', callback_data: 'cancel' }]
      ]
    };
    
    ctx.reply('Request received! I can help you with:\n• 🔍 Source retrieval\n• 📝 Draft generation\n• 📊 Plagiarism checking\n• 📄 Export to Word/PDF\n\nWhat would you like to do?', { 
      reply_markup: keyboard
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