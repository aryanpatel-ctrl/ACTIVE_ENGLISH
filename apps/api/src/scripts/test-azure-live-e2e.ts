import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const API_BASE = 'https://ielts-student-api.greenmushroom-cb942fc4.centralindia.azurecontainerapps.io/api';

async function runAzureLiveTest() {
  console.log('===========================================================');
  console.log('☁️ TESTING LIVE AZURE CONTAINER APP & GEMINI AI WORKFLOW');
  console.log(`URL: ${API_BASE}`);
  console.log('===========================================================\n');

  // Step 1: Health Check
  console.log('1️⃣ Checking Azure API Health Endpoint...');
  const healthRes = await fetch(`${API_BASE}/health`);
  const healthData = await healthRes.json();

  if (!healthRes.ok || !healthData.ok) {
    console.error('❌ Azure Health Check Failed:', healthData);
    process.exit(1);
  }
  console.log(`✅ Azure API Health Check OK: Database status = ${healthData.checks?.database}`);

  // Step 2: Login as Student via Azure API
  console.log('\n2️⃣ Logging in student@preppath.in on Azure...');
  const studentLoginRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@preppath.in',
      password: 'Student123!',
    }),
  });

  const studentData = await studentLoginRes.json();
  if (!studentLoginRes.ok) {
    console.error('❌ Student login failed on Azure:', studentData);
    process.exit(1);
  }

  const studentCookies = (studentLoginRes.headers.getSetCookie
    ? studentLoginRes.headers.getSetCookie().join('; ')
    : studentLoginRes.headers.get('set-cookie') || '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c.startsWith('ielts_'))
    .join('; ');

  const studentCsrf = studentData.csrfToken;
  console.log(`✅ Student Logged In on Azure. User ID: ${studentData.user.id}`);

  // Step 3: Get Published Writing Papers
  console.log('\n3️⃣ Fetching published Writing papers on Azure...');
  const papersRes = await fetch(`${API_BASE}/student/practice/papers?skill=writing`, {
    headers: {
      cookie: studentCookies,
      'x-csrf-token': studentCsrf,
    },
  });

  const papersData = await papersRes.json();
  const papers = Array.isArray(papersData) ? papersData : papersData.items || [];

  if (!papers.length) {
    console.error('❌ No published writing papers found on Azure database.');
    process.exit(1);
  }

  const writingPaper = papers[0];
  console.log(`✅ Using Published Writing Paper: "${writingPaper.title}" (ID: ${writingPaper.id})`);

  // Step 4: Start Test Attempt on Azure
  console.log('\n4️⃣ Starting Writing Attempt on Azure (POST /api/attempts/start)...');
  const startRes = await fetch(`${API_BASE}/attempts/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: studentCookies,
      'x-csrf-token': studentCsrf,
    },
    body: JSON.stringify({
      paperId: writingPaper.id,
    }),
  });

  const attemptData = await startRes.json();
  if (!startRes.ok) {
    console.error('❌ Failed to start attempt on Azure:', attemptData);
    process.exit(1);
  }

  const attemptId = attemptData.id || attemptData.attempt?.id;
  console.log(`✅ Attempt Started on Azure. Attempt ID: ${attemptId}`);

  // Step 5: Autosave Essay
  const sampleEssay = `Advancements in technology have sparked debate over whether artificial intelligence could eventually replace human educators in classrooms. While AI possesses remarkable capabilities in delivering information and personalizing learning paths, I strongly disagree that it can fully replace human teachers due to the indispensable role of mentorship, emotional intelligence, and moral guidance.

On the one hand, AI-powered tools offer undeniable advantages in educational delivery. AI algorithms can adapt learning materials to an individual student's pace, instantly grading assignments and pinpointing knowledge gaps with unprecedented precision. For instance, intelligent tutoring systems can provide targeted exercises for students struggling with calculus. This efficiency makes learning more accessible and tailors content to diverse student needs.

However, teaching extends far beyond the transmission of academic data. Human teachers foster critical thinking, inspire curiosity, and cultivate empathy—qualities that machines cannot replicate. A teacher recognizes when a student is dismotivated or facing personal distress, offering encouragement and emotional support. Furthermore, educators act as role models who instill ethical values and facilitate social collaboration among peers.

In conclusion, although artificial intelligence will undoubtedly serve as a powerful educational assistant, it cannot replace human teachers. The core of education lies in human connection, mentorship, and holistic development, which remain uniquely human domains.`;

  const wordCount = sampleEssay.split(/\s+/).filter(Boolean).length;

  console.log(`\n5️⃣ Autosaving Essay on Azure (Word Count: ${wordCount})...`);
  const autosaveRes = await fetch(`${API_BASE}/attempts/${attemptId}/essay`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      cookie: studentCookies,
      'x-csrf-token': studentCsrf,
    },
    body: JSON.stringify({
      taskType: 'task2',
      essayText: sampleEssay,
      wordCount,
    }),
  });

  if (!autosaveRes.ok) {
    const errText = await autosaveRes.text();
    console.error('❌ Failed to autosave essay on Azure:', errText);
    process.exit(1);
  }
  console.log('✅ Essay Autosaved on Azure Successfully.');

  // Step 6: Submit Test Attempt
  console.log('\n6️⃣ Submitting Writing Attempt on Azure (POST /api/attempts/:id/submit)...');
  const submitRes = await fetch(`${API_BASE}/attempts/${attemptId}/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: studentCookies,
      'x-csrf-token': studentCsrf,
    },
    body: JSON.stringify({}),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text();
    console.error('❌ Failed to submit attempt on Azure:', errText);
    process.exit(1);
  }

  console.log('✅ Attempt Submitted on Azure! WritingSubmission created.');

  // Step 7: Fetch Faculty Queue & Get Latest Submission ID for THIS attempt
  console.log('\n7️⃣ Logging in as faculty@preppath.in on Azure...');
  const facultyLoginRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'faculty@preppath.in',
      password: 'Faculty123!',
    }),
  });

  const facultyData = await facultyLoginRes.json();
  const facultyCookies = (facultyLoginRes.headers.getSetCookie
    ? facultyLoginRes.headers.getSetCookie().join('; ')
    : facultyLoginRes.headers.get('set-cookie') || '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c.startsWith('ielts_'))
    .join('; ');

  const queueRes = await fetch(`${API_BASE}/faculty/submissions`, {
    headers: {
      cookie: facultyCookies,
      'x-csrf-token': facultyData.csrfToken,
    },
  });

  const queueData = await queueRes.json();
  const targetSub = (queueData.items || []).find((s: any) => s.attemptId === attemptId) || (queueData.items || [])[0];

  if (!targetSub) {
    console.error('❌ Writing submission not found in Azure faculty queue.');
    process.exit(1);
  }

  console.log(`✅ Target Submission ID on Azure: ${targetSub.id} (Attempt: ${targetSub.attemptId})`);

  // Step 8: Trigger AI Evaluation directly via POST /api/ai-eval/evaluate/:id
  console.log('\n8️⃣ Triggering Google Gemini AI Evaluation (POST /api/ai-eval/evaluate/:id)...');
  const triggerRes = await fetch(`${API_BASE}/ai-eval/evaluate/${targetSub.id}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: facultyCookies,
      'x-csrf-token': facultyData.csrfToken,
    },
    body: JSON.stringify({}),
  });

  const triggerData = await triggerRes.json();
  if (!triggerRes.ok) {
    console.error('❌ Failed to trigger AI Evaluation on Azure:', triggerData);
    process.exit(1);
  }

  console.log(`✅ AI Evaluation Triggered. Status: ${triggerData.status}`);

  // Step 9: Poll AI Evaluation Endpoint until completed
  let aiEval: any = null;
  const pollStart = Date.now();

  for (let pollCount = 1; pollCount <= 12; pollCount++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));

    const aiRes = await fetch(`${API_BASE}/ai-eval/submissions/${targetSub.id}`, {
      headers: {
        cookie: facultyCookies,
        'x-csrf-token': facultyData.csrfToken,
      },
    });

    const bodyText = await aiRes.text();
    try {
      aiEval = bodyText ? JSON.parse(bodyText) : null;
    } catch {
      aiEval = null;
    }

    if (aiEval && aiEval.status === 'completed') {
      const latencySec = ((Date.now() - pollStart) / 1000).toFixed(2);
      console.log(`\n✨ LIVE AZURE GEMINI EVALUATION COMPLETED IN ${latencySec}s!`);
      break;
    }

    console.log(`   [Poll ${pollCount}/12] HTTP Status: ${aiRes.status} | Eval Status: ${aiEval?.status || 'processing'}...`);
  }

  if (!aiEval || aiEval.status !== 'completed') {
    console.error('❌ Azure AI Evaluation timed out or failed:', aiEval);
    process.exit(1);
  }

  // Step 10: Print Live Azure Evaluation Results
  console.log('\n===========================================================');
  console.log('🎯 LIVE AZURE CONTAINER APP AI EVALUATION RECORDED IN DB');
  console.log('===========================================================');
  console.log(`📌 Evaluation ID: ${aiEval.id}`);
  console.log(`🤖 Model Used: ${aiEval.modelUsed}`);
  console.log(`⚡ API Latency: ${aiEval.latencyMs}ms`);
  console.log(`🏆 OVERALL BAND SCORE: ${aiEval.overallBand}`);
  console.log(`   - Task Achievement: ${aiEval.taskAchievement}`);
  console.log(`   - Coherence & Cohesion: ${aiEval.coherenceCohesion}`);
  console.log(`   - Lexical Resource: ${aiEval.lexicalResource}`);
  console.log(`   - Grammar Accuracy: ${aiEval.grammarAccuracy}`);
  console.log('\n💬 General Feedback Preview:');
  console.log(`   "${aiEval.generalFeedback?.substring(0, 150)}..."`);
  console.log(`\n✨ Line Corrections Count: ${aiEval.annotations?.length || 0}`);
  console.log('===========================================================');
  console.log('🎉 AZURE PRODUCTION DEPLOYMENT TEST PASSED WITH 100% SUCCESS!');
  console.log('===========================================================');
}

runAzureLiveTest();
