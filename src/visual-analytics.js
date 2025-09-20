require('dotenv').config();
const axios = require('axios');

// Env vars
const GROQ_KEY = process.env.GROQ_KEY;

/**
 * Visual Analytics and Research Insights Engine
 * Features: Progress dashboards, research visualization, trend analysis, data insights
 */

// Utility: Generate progress dashboard text visualization
async function generateProgressDashboard(userData) {
  try {
    const { projects, completed, inProgress, goals, timeframe } = userData;

    const prompt = `Create a visual progress dashboard for this researcher:

Projects: ${projects || 0} total
Completed: ${completed || 0}
In Progress: ${inProgress || 0}
Goals: ${JSON.stringify(goals)}
Timeframe: ${timeframe || 'Current period'}

Generate ASCII-style dashboard with:
1. Progress bars for each major goal
2. Completion statistics
3. Time allocation visualization
4. Performance metrics
5. Trend indicators
6. Achievement highlights
7. Areas needing attention
8. Motivational insights

Use text-based charts, graphs, and visual elements.
Make it comprehensive yet easy to read in Telegram.`;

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
    console.error('Dashboard generation error:', error.message);
    return `Unable to generate dashboard: ${error.message}`;
  }
}

// Utility: Create research network visualization
async function visualizeResearchNetwork(papers, connections) {
  try {
    const paperList = papers.map(p => `${p.title} (${p.year}) - Citations: ${p.citations || 0}`).join('\n');

    const prompt = `Create a text-based visualization of this research network:

Papers:
${paperList}

Connections: ${JSON.stringify(connections)}

Generate network map showing:
1. Central/foundational papers (high influence)
2. Research clusters and themes
3. Citation relationships
4. Temporal evolution of ideas
5. Research gaps and opportunities
6. Influential authors and institutions
7. Cross-disciplinary connections

Use ASCII art, diagrams, and clear visual hierarchy.
Make relationships and influences obvious through layout.`;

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
    console.error('Network visualization error:', error.message);
    return `Unable to visualize research network: ${error.message}`;
  }
}

// Utility: Generate research trend analysis charts
async function generateTrendAnalysis(researchData, topic) {
  try {
    const prompt = `Analyze research trends for "${topic}" and create visual trend analysis:

Research data: ${JSON.stringify(researchData)}

Create text-based charts showing:
1. Publication volume over time
2. Citation trend patterns
3. Methodological evolution
4. Geographic distribution of research
5. Institutional contributions
6. Emerging vs. declining topics
7. Interdisciplinary connections
8. Future trend predictions

Use ASCII charts, bar graphs, and trend lines.
Include specific data points and statistical insights.
Make trends clearly visible and interpretable.`;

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
    console.error('Trend analysis error:', error.message);
    return `Unable to generate trend analysis: ${error.message}`;
  }
}

// Utility: Create productivity analytics visualization
async function visualizeProductivityAnalytics(activityData) {
  try {
    const activities = activityData.map(a => 
      `${a.date}: ${a.activity} - Duration: ${a.duration} - Output: ${a.output}`
    ).join('\n');

    const prompt = `Create productivity analytics visualization:

Activity data:
${activities}

Generate visual analytics including:
1. Daily/weekly productivity patterns
2. Time allocation breakdown
3. Output quality metrics
4. Peak performance periods
5. Efficiency trends
6. Goal achievement rates
7. Distraction analysis
8. Improvement recommendations

Use text-based charts, progress bars, and visual summaries.
Highlight insights and actionable recommendations.
Make patterns and trends clearly visible.`;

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
    console.error('Productivity analytics error:', error.message);
    return `Unable to visualize productivity analytics: ${error.message}`;
  }
}

// Utility: Generate research impact visualization
async function visualizeResearchImpact(impactData) {
  try {
    const prompt = `Create research impact visualization:

Impact data: ${JSON.stringify(impactData)}

Visualize:
1. Citation impact over time
2. Academic influence metrics
3. Research reach and dissemination
4. Collaboration network effects
5. Knowledge transfer indicators
6. Policy/practice influences
7. Public engagement metrics
8. Long-term impact projections

Use visual elements like:
- Impact flowcharts
- Citation trees
- Influence networks
- Reach diagrams

Make impact clear and compelling through visual hierarchy.`;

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
    console.error('Impact visualization error:', error.message);
    return `Unable to visualize research impact: ${error.message}`;
  }
}

// Utility: Create knowledge map visualization
async function createKnowledgeMap(knowledgeAreas, relationships) {
  try {
    const areasList = knowledgeAreas.map(area => 
      `${area.name} - Depth: ${area.depth} - Connections: ${area.connections}`
    ).join('\n');

    const prompt = `Create a knowledge map visualization:

Knowledge areas:
${areasList}

Relationships: ${JSON.stringify(relationships)}

Generate knowledge map showing:
1. Core expertise areas (central nodes)
2. Supporting knowledge domains
3. Learning pathways and connections
4. Knowledge gaps and opportunities
5. Skill development priorities
6. Interdisciplinary bridges
7. Mastery levels and progression
8. Future learning recommendations

Use tree diagrams, network layouts, and clear visual hierarchy.
Show knowledge depth and interconnections clearly.`;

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
    console.error('Knowledge map error:', error.message);
    return `Unable to create knowledge map: ${error.message}`;
  }
}

module.exports = {
  generateProgressDashboard,
  visualizeResearchNetwork,
  generateTrendAnalysis,
  visualizeProductivityAnalytics,
  visualizeResearchImpact,
  createKnowledgeMap
};