require('dotenv').config();
const axios = require('axios');

// Env vars
const GROQ_KEY = process.env.GROQ_KEY;
const EDEN_AI_KEY = process.env.EDEN_AI_KEY;

/**
 * Smart Academic Writing Assistant
 * Features: Style analysis, improvement suggestions, clarity enhancement, academic tone optimization
 */

// Utility: Analyze academic writing style and quality
async function analyzeWritingStyle(text, citationStyle = 'APA') {
  try {
    const prompt = `Analyze this academic text for style, clarity, and quality:

Text: "${text}"

Evaluate on:
1. Academic tone and formality (1-10)
2. Clarity and readability (1-10)
3. Argument structure and flow (1-10)
4. Use of evidence and citations (1-10)
5. Grammar and syntax quality (1-10)
6. Vocabulary appropriateness (1-10)
7. ${citationStyle} style compliance (1-10)

Provide specific feedback for improvement in each area.
Identify strengths and weaknesses.
Suggest concrete edits for the most problematic sentences.

Format as structured analysis with scores and actionable recommendations.`;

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
    console.error('Writing analysis error:', error.message);
    return `Unable to analyze writing: ${error.message}`;
  }
}

// Utility: Suggest improvements for academic writing
async function suggestWritingImprovements(text, improvementType = 'comprehensive') {
  try {
    const improvementTypes = {
      'clarity': 'clarity, readability, and sentence structure',
      'academic_tone': 'academic tone, formality, and scholarly voice',
      'argument': 'argument structure, logic, and persuasiveness',
      'conciseness': 'conciseness, wordiness, and precision',
      'comprehensive': 'all aspects of academic writing quality'
    };

    const focus = improvementTypes[improvementType] || improvementTypes.comprehensive;

    const prompt = `Improve this academic text focusing on ${focus}:

Original text: "${text}"

Provide:
1. Rewritten version with improvements
2. Explanation of changes made
3. Alternative phrasings for key sentences
4. Vocabulary enhancements
5. Structural suggestions

Maintain the original meaning while enhancing academic quality.
Highlight the most important changes.`;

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
    console.error('Writing improvement error:', error.message);
    return `Unable to suggest improvements: ${error.message}`;
  }
}

// Utility: Check and fix grammar in academic context
async function checkAcademicGrammar(text) {
  try {
    const prompt = `Perform comprehensive grammar and style checking for this academic text:

Text: "${text}"

Check for:
1. Grammar errors (subject-verb agreement, tense consistency)
2. Punctuation mistakes
3. Academic style issues (passive vs active voice)
4. Word choice problems (precision, formality)
5. Sentence structure improvements
6. Citation formatting issues
7. Common academic writing mistakes

Provide:
- Corrected version of the text
- List of errors found with explanations
- Style recommendations for academic writing
- Confidence score for each correction (1-10)

Format clearly with before/after comparisons.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.1
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Grammar check error:', error.message);
    return `Unable to check grammar: ${error.message}`;
  }
}

// Utility: Generate academic writing templates
async function generateWritingTemplate(documentType, topic, requirements = {}) {
  try {
    const templates = {
      'research_paper': 'full research paper with introduction, literature review, methodology, results, discussion, conclusion',
      'literature_review': 'systematic literature review with thematic organization',
      'case_study': 'case study analysis with background, methodology, findings, implications',
      'proposal': 'research proposal with objectives, methodology, timeline, budget',
      'abstract': 'structured abstract with background, methods, results, conclusions',
      'dissertation': 'dissertation chapter outline with detailed structure'
    };

    const templateType = templates[documentType] || templates.research_paper;
    const wordCount = requirements.wordCount || 'standard length';
    const citationStyle = requirements.citationStyle || 'APA';

    const prompt = `Generate a detailed academic writing template for a ${templateType} on "${topic}".

Requirements:
- Word count: ${wordCount}
- Citation style: ${citationStyle}
- Academic level: ${requirements.level || 'graduate'}

Include:
1. Complete structural outline with sections and subsections
2. Detailed description of what to include in each section
3. Suggested word counts for each section
4. Key points to address
5. Common mistakes to avoid
6. Quality criteria for each section
7. Example opening sentences
8. Transition strategies between sections

Make it comprehensive and actionable for academic writers.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1500,
      temperature: 0.4
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Template generation error:', error.message);
    return `Unable to generate template: ${error.message}`;
  }
}

// Utility: Enhance academic vocabulary and word choice
async function enhanceVocabulary(text, level = 'academic') {
  try {
    const levels = {
      'academic': 'scholarly and formal academic vocabulary',
      'advanced': 'sophisticated and precise academic language',
      'discipline_specific': 'field-specific terminology and jargon',
      'accessible': 'clear academic language suitable for broader audiences'
    };

    const targetLevel = levels[level] || levels.academic;

    const prompt = `Enhance the vocabulary in this academic text to use ${targetLevel}:

Original text: "${text}"

Provide:
1. Enhanced version with improved vocabulary
2. Glossary of advanced terms used
3. Explanation of vocabulary choices
4. Alternative word options for key terms
5. Context-appropriate synonyms

Maintain meaning while elevating academic sophistication.
Ensure terminology is appropriate for the academic context.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.3
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Vocabulary enhancement error:', error.message);
    return `Unable to enhance vocabulary: ${error.message}`;
  }
}

// Utility: Analyze argument structure and logical flow
async function analyzeArgumentStructure(text) {
  try {
    const prompt = `Analyze the argument structure and logical flow of this academic text:

Text: "${text}"

Evaluate:
1. Thesis clarity and strength
2. Evidence quality and relevance
3. Logical progression of ideas
4. Counter-argument consideration
5. Conclusion effectiveness
6. Transition quality between points
7. Overall persuasiveness

Provide:
- Argument map/outline
- Strengths and weaknesses identification
- Suggestions for strengthening weak points
- Recommendations for better logical flow
- Assessment of evidence gaps

Format as structured analysis with visual representation of argument flow.`;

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
    console.error('Argument analysis error:', error.message);
    return `Unable to analyze argument structure: ${error.message}`;
  }
}

module.exports = {
  analyzeWritingStyle,
  suggestWritingImprovements,
  checkAcademicGrammar,
  generateWritingTemplate,
  enhanceVocabulary,
  analyzeArgumentStructure
};