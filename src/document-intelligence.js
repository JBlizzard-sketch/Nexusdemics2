require('dotenv').config();
const axios = require('axios');
const { Telegraf } = require('telegraf');
const pdfParse = require('pdf-parse');

// Env vars
const GROQ_KEY = process.env.GROQ_KEY;
const EDEN_AI_KEY = process.env.EDEN_AI_KEY;

/**
 * Document Intelligence Engine
 * Features: PDF chat, data extraction, smart summarization, document analysis
 */

// Utility: Extract text from PDF file
async function extractTextFromPDF(pdfBuffer) {
  try {
    const data = await pdfParse(pdfBuffer);
    return {
      text: data.text,
      pages: data.numpages,
      info: data.info
    };
  } catch (error) {
    console.error('PDF extraction error:', error.message);
    return null;
  }
}

// Utility: Download and process Telegram document
async function processTelegramDocument(fileId, telegramToken) {
  try {
    // Get file info from Telegram
    const fileResponse = await axios.get(`https://api.telegram.org/bot${telegramToken}/getFile?file_id=${fileId}`);
    const filePath = fileResponse.data.result.file_path;
    const downloadUrl = `https://api.telegram.org/file/bot${telegramToken}/${filePath}`;
    
    // Download the file
    const documentResponse = await axios.get(downloadUrl, { 
      responseType: 'arraybuffer',
      timeout: 30000 
    });
    
    const buffer = Buffer.from(documentResponse.data);
    
    // Extract text if it's a PDF
    if (filePath.toLowerCase().endsWith('.pdf')) {
      return await extractTextFromPDF(buffer);
    } else {
      return { 
        text: buffer.toString('utf-8'), 
        pages: 1, 
        info: { type: 'text' } 
      };
    }
  } catch (error) {
    console.error('Document processing error:', error.message);
    return null;
  }
}

// Utility: Chat with PDF documents (document Q&A)
async function chatWithDocument(documentText, question, context = '') {
  try {
    const prompt = `You are analyzing an academic document. Based on the following document content, answer the user's question accurately and cite specific sections.

Document Content:
${documentText.substring(0, 8000)}...

Previous context: ${context}

User Question: ${question}

Provide a comprehensive answer that:
1. Directly addresses the question
2. Cites specific sections or quotes from the document
3. Explains the methodology if relevant
4. Notes any limitations or caveats
5. Suggests related questions for deeper understanding

Format your response clearly with citations.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.2
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Document chat error:', error.message);
    return `Unable to process document question: ${error.message}`;
  }
}

// Utility: Extract structured data from academic papers
async function extractDocumentData(documentText) {
  try {
    const prompt = `Extract key structured data from this academic paper:

${documentText.substring(0, 6000)}...

Extract and format as JSON:
{
  "title": "extracted title",
  "authors": ["author1", "author2"],
  "abstract": "extracted abstract",
  "keywords": ["keyword1", "keyword2"],
  "methodology": "research methodology used",
  "key_findings": ["finding1", "finding2"],
  "limitations": ["limitation1", "limitation2"],
  "research_questions": ["question1", "question2"],
  "sample_size": "if applicable",
  "data_collection": "method description",
  "statistical_methods": ["method1", "method2"],
  "conclusions": "main conclusions",
  "future_research": "suggested future directions",
  "practical_implications": "real-world applications"
}

Be precise and extract only information explicitly stated in the document.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1200,
      temperature: 0.1
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    const content = response.data.choices[0].message.content;
    try {
      return JSON.parse(content);
    } catch {
      return {
        title: "Unable to extract",
        authors: [],
        abstract: content.substring(0, 200),
        error: "JSON parsing failed, returning partial data"
      };
    }
  } catch (error) {
    console.error('Data extraction error:', error.message);
    return { error: `Extraction failed: ${error.message}` };
  }
}

// Utility: Generate multi-level document summaries
async function generateDocumentSummary(documentText, level = 'detailed') {
  try {
    const levels = {
      'brief': { tokens: 200, focus: 'main findings and conclusions only' },
      'detailed': { tokens: 500, focus: 'methodology, findings, implications' },
      'comprehensive': { tokens: 800, focus: 'full analysis including background, methods, results, discussion' }
    };

    const config = levels[level] || levels.detailed;
    
    const prompt = `Create a ${level} summary of this academic document focusing on ${config.focus}:

${documentText.substring(0, 8000)}...

Summary requirements:
1. Start with paper type and main research question
2. Describe methodology and approach
3. Highlight key findings with specific data/numbers
4. Explain significance and implications
5. Note limitations and future research
6. Use academic language but keep it accessible

Format with clear sections and bullet points where appropriate.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: config.tokens,
      temperature: 0.3
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Summary generation error:', error.message);
    return `Unable to generate summary: ${error.message}`;
  }
}

// Utility: Analyze document quality and credibility
async function analyzeDocumentCredibility(documentText, metadata = {}) {
  try {
    const prompt = `Analyze the academic credibility of this document:

Metadata: ${JSON.stringify(metadata)}

Document excerpt:
${documentText.substring(0, 4000)}...

Evaluate and score (1-10) on:
1. Research methodology rigor
2. Statistical analysis quality
3. Literature review comprehensiveness
4. Results presentation clarity
5. Discussion depth and objectivity
6. Ethical considerations
7. Reproducibility of methods
8. Citation quality and recency
9. Potential bias indicators
10. Overall academic standards

Provide specific examples and recommendations for improvement.
Format as structured analysis with scores and detailed feedback.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.2
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Credibility analysis error:', error.message);
    return `Unable to analyze credibility: ${error.message}`;
  }
}

// Utility: Compare multiple documents for similarities and differences
async function compareDocuments(documents, comparisonType = 'methodology') {
  try {
    const docSummaries = documents.map((doc, i) => 
      `Document ${i + 1}: ${doc.title}\n${doc.text?.substring(0, 1000)}...`
    ).join('\n\n');

    const comparisonTypes = {
      'methodology': 'research methods, data collection, analysis approaches',
      'findings': 'key results, statistical outcomes, conclusions',
      'theoretical': 'theoretical frameworks, conceptual models, paradigms',
      'comprehensive': 'all aspects including methods, findings, implications'
    };

    const focus = comparisonTypes[comparisonType] || comparisonTypes.comprehensive;

    const prompt = `Compare these academic documents focusing on ${focus}:

${docSummaries}

Provide a structured comparison including:
1. Similarities in approach/findings
2. Key differences and contradictions
3. Complementary insights
4. Research gaps identified
5. Synthesis of findings
6. Recommendations for further research

Use comparison tables and clear categorization.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1200,
      temperature: 0.3
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Document comparison error:', error.message);
    return `Unable to compare documents: ${error.message}`;
  }
}

// Utility: Generate research questions from document analysis
async function generateResearchQuestions(documentText, questionType = 'future') {
  try {
    const questionTypes = {
      'future': 'future research directions and unexplored areas',
      'methodological': 'alternative methodological approaches and improvements',
      'theoretical': 'theoretical extensions and conceptual developments',
      'practical': 'practical applications and implementation questions',
      'critical': 'critical evaluation and potential challenges'
    };

    const focus = questionTypes[questionType] || questionTypes.future;

    const prompt = `Based on this academic document, generate thoughtful research questions focused on ${focus}:

${documentText.substring(0, 6000)}...

Generate 10 research questions that:
1. Build on the current findings
2. Address identified limitations
3. Explore new methodological approaches
4. Consider practical applications
5. Challenge or extend theoretical frameworks

Format each question with:
- The research question
- Rationale (why this question matters)
- Suggested methodology
- Expected contribution

Make questions specific, feasible, and academically rigorous.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1200,
      temperature: 0.4
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Research question generation error:', error.message);
    return `Unable to generate research questions: ${error.message}`;
  }
}

// Utility: Extract and analyze figures/tables from document
async function analyzeFiguresAndTables(documentText) {
  try {
    const prompt = `Identify and analyze all figures, tables, and data visualizations mentioned in this document:

${documentText.substring(0, 8000)}...

For each figure/table found:
1. Extract the caption/title
2. Describe what data is presented
3. Explain the key insights shown
4. Note any trends or patterns
5. Assess the quality of data presentation
6. Suggest improvements if applicable

Also provide:
- Overall assessment of data visualization quality
- Missing visualizations that would enhance understanding
- Recommendations for better data presentation

Format as structured analysis with clear sections for each figure/table.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.2
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Figure/table analysis error:', error.message);
    return `Unable to analyze figures and tables: ${error.message}`;
  }
}

module.exports = {
  chatWithDocument,
  extractDocumentData,
  generateDocumentSummary,
  analyzeDocumentCredibility,
  compareDocuments,
  generateResearchQuestions,
  analyzeFiguresAndTables,
  extractTextFromPDF,
  processTelegramDocument
};