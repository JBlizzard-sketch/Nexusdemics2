require('dotenv').config();
const axios = require('axios');
const { google } = require('googleapis');

// Env vars
const GROQ_KEY = process.env.GROQ_KEY;
const GOOGLE_SHEETS_ID = process.env.GOOGLE_SHEETS_ID;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

/**
 * Workflow Automation Engine
 * Features: Smart scheduling, deadline tracking, project management, progress monitoring
 */

// Utility: Create intelligent project timeline
async function createProjectTimeline(projectDetails) {
  try {
    const { title, deadline, complexity, requirements } = projectDetails;
    
    const prompt = `Create a detailed project timeline for this academic project:

Project: ${title}
Deadline: ${deadline}
Complexity: ${complexity} (1-10 scale)
Special requirements: ${requirements || 'None specified'}

Generate a realistic timeline with:
1. Project phases and milestones
2. Time allocation for each phase
3. Dependencies between tasks
4. Buffer time for revisions
5. Critical path identification
6. Risk factors and contingencies
7. Quality checkpoints
8. Collaboration deadlines

Format as structured timeline with dates, tasks, and recommendations.
Include time estimates for literature review, research, writing, and revision phases.`;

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
    console.error('Timeline creation error:', error.message);
    return `Unable to create timeline: ${error.message}`;
  }
}

// Utility: Smart deadline management and reminders
async function manageDeadlines(userProjects, currentDate) {
  try {
    const projectList = userProjects.map(p => 
      `${p.title} - Due: ${p.deadline} - Status: ${p.status} - Progress: ${p.progress}%`
    ).join('\n');

    const prompt = `Analyze these academic projects and provide smart deadline management:

Current date: ${currentDate}
Projects:
${projectList}

Provide:
1. Priority ranking based on deadlines and importance
2. Risk assessment for each project (likelihood of missing deadline)
3. Recommended actions for each project
4. Time allocation suggestions
5. Early warning alerts for upcoming deadlines
6. Workload balancing recommendations
7. Stress management suggestions

Format as actionable dashboard with clear priorities and next steps.`;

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
    console.error('Deadline management error:', error.message);
    return `Unable to manage deadlines: ${error.message}`;
  }
}

// Utility: Track research progress and productivity
async function trackResearchProgress(userHistory, goals) {
  try {
    const historyText = userHistory.map(h => 
      `${h.date}: ${h.activity} - ${h.outcome} - Time: ${h.timeSpent || 'N/A'}`
    ).join('\n');

    const prompt = `Analyze research progress and provide productivity insights:

Research history:
${historyText}

Current goals:
${JSON.stringify(goals)}

Analyze:
1. Progress patterns and trends
2. Productivity metrics (papers read, words written, etc.)
3. Time allocation efficiency
4. Goal achievement rate
5. Bottlenecks and challenges
6. Peak productivity periods
7. Areas for improvement

Provide:
- Visual progress summary
- Productivity recommendations
- Goal adjustment suggestions
- Time management strategies
- Motivational insights

Format as comprehensive progress report with actionable insights.`;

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
    console.error('Progress tracking error:', error.message);
    return `Unable to track progress: ${error.message}`;
  }
}

// Utility: Generate automated research plans
async function generateResearchPlan(researchQuestion, constraints) {
  try {
    const { timeframe, resources, expertise, budget } = constraints;

    const prompt = `Create a comprehensive research plan for this question:

Research Question: ${researchQuestion}

Constraints:
- Timeframe: ${timeframe}
- Available resources: ${resources}
- Researcher expertise: ${expertise}
- Budget: ${budget || 'Limited'}

Generate detailed plan including:
1. Research methodology selection and justification
2. Literature review strategy
3. Data collection plan
4. Analysis approach
5. Timeline with milestones
6. Resource requirements
7. Risk mitigation strategies
8. Quality assurance measures
9. Ethical considerations
10. Publication strategy

Make it actionable with specific steps and realistic timelines.`;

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
    console.error('Research plan generation error:', error.message);
    return `Unable to generate research plan: ${error.message}`;
  }
}

// Utility: Intelligent task prioritization
async function prioritizeTasks(tasks, criteria) {
  try {
    const taskList = tasks.map(t => 
      `${t.title} - Deadline: ${t.deadline} - Effort: ${t.effort} - Importance: ${t.importance}`
    ).join('\n');

    const prompt = `Prioritize these academic tasks using intelligent criteria:

Tasks:
${taskList}

Prioritization criteria:
- Deadlines and time constraints
- Academic importance and impact
- Effort required vs. available time
- Dependencies between tasks
- Strategic value for career/research
- ${criteria || 'Standard academic priorities'}

Provide:
1. Ranked task list with reasoning
2. Suggested scheduling order
3. Time blocking recommendations
4. Risk assessment for each task
5. Productivity optimization tips
6. Alternative approaches for high-effort tasks

Format as actionable priority dashboard with clear next steps.`;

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
    console.error('Task prioritization error:', error.message);
    return `Unable to prioritize tasks: ${error.message}`;
  }
}

// Utility: Academic calendar integration and event management
async function manageAcademicCalendar(events, preferences) {
  try {
    const eventList = events.map(e => 
      `${e.title} - Date: ${e.date} - Type: ${e.type} - Importance: ${e.importance}`
    ).join('\n');

    const prompt = `Optimize academic calendar management:

Upcoming events:
${eventList}

User preferences: ${JSON.stringify(preferences)}

Provide:
1. Optimized schedule recommendations
2. Preparation timelines for important events
3. Conflict identification and resolution
4. Travel and logistics planning
5. Networking opportunities identification
6. Workload balancing around events
7. Strategic event selection advice

Include specific preparation checklists for conferences, deadlines, and presentations.
Format as comprehensive calendar strategy with actionable recommendations.`;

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
    console.error('Calendar management error:', error.message);
    return `Unable to manage calendar: ${error.message}`;
  }
}

module.exports = {
  createProjectTimeline,
  manageDeadlines,
  trackResearchProgress,
  generateResearchPlan,
  prioritizeTasks,
  manageAcademicCalendar
};