require('dotenv').config();
const axios = require('axios');
const { google } = require('googleapis');

// Env vars
const GROQ_KEY = process.env.GROQ_KEY;
const GOOGLE_SHEETS_ID = process.env.GOOGLE_SHEETS_ID;
const GOOGLE_DRIVE_FOLDER_ID = process.env.GOOGLE_DRIVE_FOLDER_ID;

/**
 * Academic Collaboration Tools
 * Features: Team coordination, peer review, shared projects, networking
 */

// Utility: Facilitate peer review process
async function initiatePeerReview(documentText, reviewCriteria) {
  try {
    const prompt = `Conduct a comprehensive peer review of this academic document:

Document text: "${documentText.substring(0, 6000)}..."

Review criteria: ${JSON.stringify(reviewCriteria)}

Provide detailed feedback on:
1. Content quality and accuracy
2. Methodology rigor and appropriateness
3. Literature review comprehensiveness
4. Data analysis and interpretation
5. Writing clarity and organization
6. Citation quality and completeness
7. Logical flow and argumentation
8. Originality and contribution
9. Ethical considerations
10. Suggestions for improvement

Format as structured peer review with:
- Executive summary
- Detailed section-by-section feedback
- Specific line edits and suggestions
- Overall recommendation (accept/revise/reject)
- Priority areas for improvement

Be constructive and specific in feedback.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1500,
      temperature: 0.2
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Peer review error:', error.message);
    return `Unable to conduct peer review: ${error.message}`;
  }
}

// Utility: Generate collaboration recommendations
async function generateCollaborationRecommendations(userProfile, researchInterests) {
  try {
    const prompt = `Based on this researcher's profile and interests, suggest collaboration opportunities:

User profile: ${JSON.stringify(userProfile)}
Research interests: ${researchInterests.join(', ')}

Identify potential collaboration opportunities including:
1. Complementary expertise areas
2. Suggested collaboration types (co-authoring, data sharing, joint proposals)
3. Conference networking strategies
4. Online community participation
5. Cross-disciplinary collaboration potential
6. Mentorship opportunities (giving/receiving)
7. Research group formation suggestions
8. Grant application partnerships

Provide:
- Specific collaboration strategies
- Networking action items
- Platform recommendations
- Timeline for building relationships
- Success metrics for collaborations

Format as actionable collaboration roadmap.`;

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
    console.error('Collaboration recommendations error:', error.message);
    return `Unable to generate collaboration recommendations: ${error.message}`;
  }
}

// Utility: Manage shared research projects
async function manageSharedProject(projectData, teamMembers) {
  try {
    const memberList = teamMembers.map(m => 
      `${m.name} - Role: ${m.role} - Expertise: ${m.expertise} - Availability: ${m.availability}`
    ).join('\n');

    const prompt = `Create a comprehensive management plan for this shared research project:

Project: ${JSON.stringify(projectData)}

Team members:
${memberList}

Develop management strategy including:
1. Role and responsibility matrix
2. Communication protocols and schedules
3. Milestone planning and tracking
4. Conflict resolution procedures
5. Quality control measures
6. Resource sharing arrangements
7. Intellectual property agreements
8. Progress monitoring systems
9. Risk management strategies
10. Success metrics and evaluation

Provide specific tools and workflows for effective collaboration.
Include contingency plans for common collaboration challenges.`;

    const response = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-70b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1500,
      temperature: 0.3
    }, {
      headers: { 'Authorization': `Bearer ${GROQ_KEY}` }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('Project management error:', error.message);
    return `Unable to manage shared project: ${error.message}`;
  }
}

// Utility: Coordinate research team communication
async function coordinateTeamCommunication(teamData, communicationNeeds) {
  try {
    const prompt = `Design optimal communication strategy for this research team:

Team composition: ${JSON.stringify(teamData)}
Communication needs: ${JSON.stringify(communicationNeeds)}

Create communication plan including:
1. Communication channels and purposes
2. Meeting schedules and formats
3. Decision-making processes
4. Information sharing protocols
5. Conflict resolution mechanisms
6. Progress reporting systems
7. External communication guidelines
8. Emergency communication procedures

Provide:
- Platform recommendations (Slack, Teams, Discord, etc.)
- Meeting templates and agendas
- Communication best practices
- Cultural and timezone considerations
- Documentation strategies

Format as implementable communication framework.`;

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
    console.error('Communication coordination error:', error.message);
    return `Unable to coordinate team communication: ${error.message}`;
  }
}

// Utility: Generate networking strategies
async function generateNetworkingStrategy(careerGoals, currentNetwork) {
  try {
    const prompt = `Develop a strategic networking plan for academic/research career advancement:

Career goals: ${JSON.stringify(careerGoals)}
Current network: ${JSON.stringify(currentNetwork)}

Create networking strategy including:
1. Target audience identification
2. Platform-specific strategies (LinkedIn, ResearchGate, Academia.edu, Twitter)
3. Conference and event planning
4. Content sharing strategies
5. Relationship building techniques
6. Mentorship network development
7. Industry vs. academic networking balance
8. International collaboration opportunities
9. Online presence optimization
10. Follow-up and relationship maintenance

Provide:
- Specific action items with timelines
- Templates for outreach messages
- Networking success metrics
- Personal branding recommendations

Format as actionable networking roadmap.`;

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
    console.error('Networking strategy error:', error.message);
    return `Unable to generate networking strategy: ${error.message}`;
  }
}

// Utility: Facilitate knowledge sharing sessions
async function facilitateKnowledgeSharing(sessionTopic, participants) {
  try {
    const participantList = participants.map(p => 
      `${p.name} - Expertise: ${p.expertise} - Experience: ${p.experience}`
    ).join('\n');

    const prompt = `Design a knowledge sharing session on "${sessionTopic}":

Participants:
${participantList}

Create session plan including:
1. Learning objectives and outcomes
2. Session structure and timeline
3. Interactive activities and discussions
4. Knowledge transfer mechanisms
5. Preparation materials and prerequisites
6. Follow-up actions and resources
7. Assessment and feedback methods
8. Documentation and sharing strategies

Provide:
- Detailed agenda with time allocations
- Facilitation techniques and tips
- Engagement strategies for different learning styles
- Technology tools and platforms
- Success metrics and evaluation criteria

Format as comprehensive session guide.`;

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
    console.error('Knowledge sharing facilitation error:', error.message);
    return `Unable to facilitate knowledge sharing: ${error.message}`;
  }
}

module.exports = {
  initiatePeerReview,
  generateCollaborationRecommendations,
  manageSharedProject,
  coordinateTeamCommunication,
  generateNetworkingStrategy,
  facilitateKnowledgeSharing
};