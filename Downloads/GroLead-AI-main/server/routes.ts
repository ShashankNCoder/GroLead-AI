import type { Express } from "express";
import { createServer, type Server } from "http";
import { suggestTemplateContent } from './ai';
import { WhatsAppService } from './whatsapp';
import { getMongoDb } from './mongo';
import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth endpoints
  app.post('/api/auth/signup', async (req, res) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
      const db = await getMongoDb();
      const users = db.collection('users');
      const existing = await users.findOne({ email });
      if (existing) return res.status(409).json({ error: 'User already exists' });
      const password_hash = await bcrypt.hash(password, 10);
      const user = { email, password_hash, emailVerified: false, created_at: new Date(), updated_at: new Date() };
      const { insertedId } = await users.insertOne(user);
      (req.session as any).user = { _id: insertedId.toString(), email, emailVerified: false };
      res.json({ user: { id: insertedId.toString(), email, emailVerified: false } });
    } catch (e) {
      console.error('POST /api/auth/signup error:', e);
      res.status(500).json({ error: 'Failed to sign up' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
      const db = await getMongoDb();
      const users = db.collection('users');
      const user = await users.findOne({ email });
      if (!user) return res.status(401).json({ error: 'Invalid credentials' });
      const ok = await bcrypt.compare(password, user.password_hash);
      if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
      (req.session as any).user = { _id: user._id.toString(), email: user.email, emailVerified: !!user.emailVerified };
      res.json({ user: { id: user._id.toString(), email: user.email, emailVerified: !!user.emailVerified } });
    } catch (e) {
      console.error('POST /api/auth/login error:', e);
      res.status(500).json({ error: 'Failed to log in' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    req.session.destroy(() => {
      res.json({ ok: true });
    });
  });

  app.get('/api/auth/me', async (req, res) => {
    const sessUser = (req.session as any).user || null;
    if (!sessUser) return res.json({ user: null });
    try {
      const db = await getMongoDb();
      const users = db.collection('users');
      const user = await users.findOne({ _id: new ObjectId(sessUser._id) });
      if (!user) return res.json({ user: null });
      res.json({ user: { id: user._id.toString(), email: user.email, emailVerified: !!user.emailVerified } });
    } catch {
      res.json({ user: sessUser });
    }
  });

  // OTP endpoints (email verification)
  app.post('/api/auth/request-otp', requireAuth, async (req, res) => {
    try {
      const user = (req.session as any).user;
      const db = await getMongoDb();
      const codes = db.collection('email_verification_codes');
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await codes.updateOne(
        { email: user.email },
        { $set: { code, expiresAt, used: false, created_at: new Date() } },
        { upsert: true }
      );
      // Send email if SMTP configured, else log to console
      const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env as any;
      if (SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS && SMTP_FROM) {
        const transporter = nodemailer.createTransport({
          host: SMTP_HOST,
          port: Number(SMTP_PORT),
          secure: Number(SMTP_PORT) === 465,
          auth: { user: SMTP_USER, pass: SMTP_PASS },
        });
        const info = await transporter.sendMail({
          from: SMTP_FROM,
          to: user.email,
          subject: 'Your GroLead AI Verification Code',
          text: `Your verification code is ${code}. It expires in 10 minutes.`,
          html: `<p>Your verification code is <b>${code}</b>. It expires in 10 minutes.</p>`,
        });
        console.log('OTP email sent:', info.messageId);
      } else {
        console.log('OTP for', user.email, '=>', code);
      }
      res.json({ ok: true });
    } catch (e) {
      console.error('POST /api/auth/request-otp error:', e);
      res.status(500).json({ error: 'Failed to generate OTP' });
    }
  });

  app.post('/api/auth/verify-otp', requireAuth, async (req, res) => {
    try {
      const { code } = req.body || {};
      if (!code) return res.status(400).json({ error: 'Code is required' });
      const user = (req.session as any).user;
      const db = await getMongoDb();
      const codes = db.collection('email_verification_codes');
      const rec = await codes.findOne({ email: user.email, code, used: false });
      if (!rec) return res.status(400).json({ error: 'Invalid code' });
      if (new Date(rec.expiresAt).getTime() < Date.now()) return res.status(400).json({ error: 'Code expired' });
      await codes.updateOne({ _id: rec._id }, { $set: { used: true, used_at: new Date() } });
      const users = db.collection('users');
      await users.updateOne({ email: user.email }, { $set: { emailVerified: true, updated_at: new Date() } });
      (req.session as any).user = { ...user, emailVerified: true };
      res.json({ ok: true });
    } catch (e) {
      console.error('POST /api/auth/verify-otp error:', e);
      res.status(500).json({ error: 'Failed to verify OTP' });
    }
  });

  // Password reset: request code via email
  app.post('/api/auth/request-password-reset', async (req, res) => {
    try {
      const { email } = req.body || {};
      if (!email) return res.status(400).json({ error: 'Email is required' });
      const db = await getMongoDb();
      const users = db.collection('users');
      const user = await users.findOne({ email });
      // Do not reveal if user exists
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const resets = db.collection('password_resets');
      await resets.updateOne(
        { email },
        { $set: { code, expiresAt, used: false, created_at: new Date() } },
        { upsert: true }
      );
      const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env as any;
      if (SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS && SMTP_FROM) {
        const transporter = nodemailer.createTransport({
          host: SMTP_HOST,
          port: Number(SMTP_PORT),
          secure: Number(SMTP_PORT) === 465,
          auth: { user: SMTP_USER, pass: SMTP_PASS },
        });
        await transporter.sendMail({
          from: SMTP_FROM,
          to: email,
          subject: 'GroLead AI Password Reset Code',
          text: `Your password reset code is ${code}. It expires in 15 minutes.`,
          html: `<p>Your password reset code is <b>${code}</b>. It expires in 15 minutes.</p>`,
        });
      } else {
        console.log('Password reset code for', email, '=>', code);
      }
      res.json({ ok: true });
    } catch (e) {
      console.error('POST /api/auth/request-password-reset error:', e);
      res.status(500).json({ error: 'Failed to request password reset' });
    }
  });

  // Password reset: complete
  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const { email, code, newPassword } = req.body || {};
      if (!email || !code || !newPassword) return res.status(400).json({ error: 'Email, code and newPassword are required' });
      const db = await getMongoDb();
      const resets = db.collection('password_resets');
      const rec = await resets.findOne({ email, code, used: false });
      if (!rec) return res.status(400).json({ error: 'Invalid code' });
      if (new Date(rec.expiresAt).getTime() < Date.now()) return res.status(400).json({ error: 'Code expired' });
      await resets.updateOne({ _id: rec._id }, { $set: { used: true, used_at: new Date() } });
      const users = db.collection('users');
      const password_hash = await bcrypt.hash(newPassword, 10);
      await users.updateOne({ email }, { $set: { password_hash, updated_at: new Date() } });
      res.json({ ok: true });
    } catch (e) {
      console.error('POST /api/auth/reset-password error:', e);
      res.status(500).json({ error: 'Failed to reset password' });
    }
  });

  function requireAuth(req: any, res: any, next: any) {
    if (req.session && req.session.user) return next();
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  function requireVerified(req: any, res: any, next: any) {
    if (!(req.session && req.session.user)) {
      return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
    if (!req.session.user.emailVerified) {
      return res.status(403).json({ error: 'Email not verified', code: 'EMAIL_NOT_VERIFIED' });
    }
    return next();
  }
  // DB connectivity check
  app.get('/api/db-ping', async (_req, res) => {
    try {
      const db = await getMongoDb();
      const result = await db.command({ ping: 1 });
      res.json({ ok: true, db: db.databaseName, result });
    } catch (error: any) {
      console.error('DB ping failed:', error);
      res.status(500).json({ ok: false, error: error?.message || String(error) });
    }
  });
  // Analytics API Endpoint - Register this first
  app.get('/api/analytics', requireVerified, async (req, res) => {
    try {
      const { user_id } = req.query;
      
      if (!user_id) {
        return res.status(400).json({ error: 'User ID is required' });
      }

      const db = await getMongoDb();
      const aiResultsCol = db.collection('ai_scoring_results');
      const leadsCol = db.collection('leads');

      const since = new Date(Date.now() - 7 * 7 * 24 * 60 * 60 * 1000);
      const aiScoringResults = await aiResultsCol
        .find({ user_id, created_at: { $gte: since } })
        .sort({ created_at: 1 })
        .toArray();

      // Process the data to get weekly totals
      const weeklyData = new Map();
      const now = new Date();

      // Initialize the last 7 weeks
      for (let i = 0; i < 7; i++) {
        const date = new Date(now);
        date.setDate(date.getDate() - (6 - i) * 7);
        const weekKey = date.toISOString().split('T')[0];
        weeklyData.set(weekKey, {
          week: `Week ${i + 1}`,
          total: 0,
          highPriority: 0
        });
      }

      // Fill in the data
      aiScoringResults?.forEach((result: any) => {
        const date = new Date(result.created_at);
        const weekKey = date.toISOString().split('T')[0];
        const weekData = weeklyData.get(weekKey);
        
        if (weekData) {
          weekData.total++;
          if (result.score >= 70) {
            weekData.highPriority++;
          }
        }
      });

      // Convert to array and sort by week
      const aiScoredLeads = Array.from(weeklyData.values());

      // Get lead source data
      const leadSourceData = await leadsCol
        .find({ user_id }, { projection: { source: 1 } })
        .toArray();

      // Process lead source data
      const sourceCounts = new Map();
      leadSourceData?.forEach((lead: any) => {
        const source = lead.source || 'Unknown';
        sourceCounts.set(source, (sourceCounts.get(source) || 0) + 1);
      });

      const totalLeads = leadSourceData?.length || 0;
      const processedSourceData = Array.from(sourceCounts.entries()).map(([name, count]) => ({
        name,
        value: Math.round((count / totalLeads) * 100),
        color: getSourceColor(name)
      }));

      // Get leads conversion data
      const leadsData = await leadsCol
        .find({ user_id, created_at: { $gte: since } }, { projection: { created_at: 1, status: 1 } })
        .toArray();

      // Process leads conversion data
      const conversionData = new Map();
      leadsData?.forEach((lead: any) => {
        const date = new Date(lead.created_at);
        const weekKey = date.toISOString().split('T')[0];
        const weekData = conversionData.get(weekKey) || { added: 0, converted: 0 };
        weekData.added++;
        if (lead.status === 'converted') {
          weekData.converted++;
        }
        conversionData.set(weekKey, weekData);
      });

      const leadsConversionData = Array.from(conversionData.entries()).map(([week, data]) => ({
        week,
        ...data
      }));

      res.json({
        aiScoredLeads,
        leadsConversionData,
        leadSourceData: processedSourceData,
        topProductsData: [] // Keep this empty for now
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
      res.status(500).json({ error: 'Failed to fetch analytics data' });
    }
  });

  // Helper function to get consistent colors for lead sources
  function getSourceColor(source: string): string {
    const colors: { [key: string]: string } = {
      'Website': '#3B82F6',
      'Referral': '#10B981',
      'Social Media': '#F59E0B',
      'Email': '#EF4444',
      'Phone': '#8B5CF6',
      'Other': '#6B7280',
      'Unknown': '#9CA3AF'
    };
    return colors[source] || colors['Other'];
  }

  // WhatsApp messaging endpoints
  app.post("/api/whatsapp/send", requireVerified, async (req, res) => {
    const { messages } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "No messages to send" });
    }

      const whatsappService = WhatsAppService.getInstance();
    const results: any[] = [];

    for (const msg of messages) {
      // Defensive: ensure phoneNumber and message are present and strings
      if (!msg.phoneNumber || !msg.message) {
        console.error("Skipping message due to missing phoneNumber or message", msg);
        results.push({ phoneNumber: msg.phoneNumber, error: "Missing phoneNumber or message" });
        continue;
      }
      const to = String(msg.phoneNumber).trim();
      const body = String(msg.message).trim();
      const attachments = Array.isArray(msg.attachments) ? msg.attachments : [];
      
      if (!to || !body) {
        console.error("Skipping message due to empty phoneNumber or message", { to, body });
        results.push({ phoneNumber: to, error: "Empty phoneNumber or message" });
        continue;
      }
      try {
        const result = await whatsappService.sendMessage(to, body);
        const apiResponses = Array.isArray(result) ? result : [result];
        results.push({ phoneNumber: to, result: apiResponses });
      } catch (error: any) {
        results.push({ phoneNumber: to, error: error.message || error });
      }
    }

    res.json({ results });
  });

  app.post("/api/whatsapp/template", requireVerified, async (req, res) => {
    try {
      const { phoneNumber, templateName, parameters } = req.body;
      const whatsappService = WhatsAppService.getInstance();
      const result = await whatsappService.sendTemplate(phoneNumber, templateName, parameters);
      res.json(result);
    } catch (error) {
      console.error('Error in WhatsApp template route:', error);
      res.status(500).json({ error: 'Failed to send WhatsApp template' });
    }
  });

  app.get("/api/whatsapp/status/:messageId", requireVerified, async (req, res) => {
    try {
      const { messageId } = req.params;
      const whatsappService = WhatsAppService.getInstance();
      const result = await whatsappService.getMessageStatus(messageId);
      res.json(result);
    } catch (error) {
      console.error('Error in WhatsApp status route:', error);
      res.status(500).json({ error: 'Failed to get message status' });
    }
  });

  // AI Template Suggestion Endpoint
  app.post("/api/ai/suggest-template", requireVerified, async (req, res) => {
    try {
      const { name, category } = req.body;
      if (!name || !category) {
        return res.status(400).json({ error: "Missing name or category" });
      }
      const suggestion = await suggestTemplateContent({ name, category });
      if (!suggestion) {
        return res.status(500).json({ error: "No suggestion returned from OpenAI" });
      }
      res.json({ suggestion });
    } catch (error: any) {
      console.error("AI template suggestion error:", error);
      res.status(500).json({ error: error?.message || "Failed to get AI suggestion" });
    }
  });

  // Leads CRUD via MongoDB
  app.get('/api/leads', requireVerified, async (req, res) => {
    try {
      const { user_id } = req.query as { user_id?: string };
      const db = await getMongoDb();
      const leadsCol = db.collection('leads');
      const aiResultsCol = db.collection('ai_scoring_results');
      
      const query: any = {};
      if (user_id) query.user_id = user_id;
      const leads = await leadsCol.find(query).sort({ created_at: -1 }).toArray();
      
      // Fetch AI scoring results for all leads
      const leadIds = leads.map(lead => lead._id.toString());
      const aiResults = await aiResultsCol.find({ 
        lead_id: { $in: leadIds } 
      }).toArray();
      
      // Create a map of lead_id to AI results for quick lookup
      const aiResultsMap = new Map();
      aiResults.forEach(result => {
        aiResultsMap.set(result.lead_id, result);
      });
      
      // Merge AI scoring data with leads
      const leadsWithAI = leads.map(lead => {
        const aiResult = aiResultsMap.get(lead._id.toString());
        return {
          ...lead,
          id: lead._id.toString(),
          aiScore: aiResult?.score || 0,
          aiReason: aiResult?.ai_reasoning || null,
          bestContactTime: aiResult?.best_contact_time || null,
          suggestedActions: aiResult?.suggested_actions || [],
          textMessagePoints: aiResult?.text_message_points || null,
          callTalkingPoints: aiResult?.call_talking_points || null,
          aiType: aiResult?.score >= 80 ? 'High Priority' : 
                  aiResult?.score >= 60 ? 'Medium Priority' : 
                  aiResult?.score >= 40 ? 'Low Priority' : 'Very Low Priority'
        };
      });
      
      res.json({ leads: leadsWithAI });
    } catch (e) {
      console.error('GET /api/leads error:', e);
      res.status(500).json({ error: 'Failed to fetch leads' });
    }
  });

  app.post('/api/leads', requireVerified, async (req, res) => {
    try {
      const lead = req.body || {};
      lead.created_at = new Date();
      const db = await getMongoDb();
      const leadsCol = db.collection('leads');
      const { insertedId } = await leadsCol.insertOne(lead);
      res.json({ id: insertedId, ...lead });
    } catch (e) {
      res.status(500).json({ error: 'Failed to create lead' });
    }
  });

  app.patch('/api/leads/:id', requireVerified, async (req, res) => {
    try {
      const { id } = req.params;
      const update = req.body || {};
      const db = await getMongoDb();
      const leadsCol = db.collection('leads');
      await leadsCol.updateOne({ _id: new ObjectId(id) }, { $set: update });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to update lead' });
    }
  });

  app.delete('/api/leads/:id', requireVerified, async (req, res) => {
    try {
      const { id } = req.params;
      const db = await getMongoDb();
      const leadsCol = db.collection('leads');
      await leadsCol.deleteOne({ _id: new ObjectId(id) });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to delete lead' });
    }
  });

  // Message Templates CRUD via MongoDB
  app.get('/api/message-templates', requireVerified, async (_req, res) => {
    try {
      const db = await getMongoDb();
      const col = db.collection('message_templates');
      const templates = await col.find({}).sort({ created_at: -1 }).toArray();
      res.json({ templates });
    } catch (e) {
      console.error('GET /api/message-templates error:', e);
      res.status(500).json({ error: 'Failed to fetch templates' });
    }
  });

  app.post('/api/message-templates', requireVerified, async (req, res) => {
    try {
      const template = { ...req.body, created_at: new Date() };
      const db = await getMongoDb();
      const col = db.collection('message_templates');
      const { insertedId } = await col.insertOne(template);
      res.json({ id: insertedId, ...template });
    } catch (e) {
      res.status(500).json({ error: 'Failed to create template' });
    }
  });

  app.patch('/api/message-templates/:id', requireVerified, async (req, res) => {
    try {
      const { id } = req.params;
      const update = req.body || {};
      const db = await getMongoDb();
      const col = db.collection('message_templates');
      await col.updateOne({ _id: new ObjectId(id) }, { $set: update });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to update template' });
    }
  });

  app.delete('/api/message-templates/:id', requireVerified, async (req, res) => {
    try {
      const { id } = req.params;
      const db = await getMongoDb();
      const col = db.collection('message_templates');
      await col.deleteOne({ _id: new ObjectId(id) });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to delete template' });
    }
  });

  // Test endpoint to manually clear and re-score
  app.post('/api/ai/test-clear-and-score', requireVerified, async (req, res) => {
    try {
      console.log('=== TEST: Clear and Score ===');
      
      // Clear heuristic data
      const db = await getMongoDb();
      const aiResultsCol = db.collection('ai_scoring_results');
      const clearResult = await aiResultsCol.deleteMany({
        ai_reasoning: { $regex: /Heuristic fallback/i }
      });
      console.log('Cleared heuristic records:', clearResult.deletedCount);
      
      // Get a test lead
      const leadsCol = db.collection('leads');
      const testLead = await leadsCol.findOne({});
      
      if (!testLead) {
        return res.json({ success: false, error: 'No leads found' });
      }
      
      console.log('Test lead:', testLead.name);
      
      // Score the lead
      const { scoreLeadWithAI } = await import('./ai');
      const scoring = await scoreLeadWithAI(testLead as any);
      
      console.log('Scoring result:', {
        score: scoring.score,
        reason: scoring.reason.substring(0, 100) + '...'
      });
      
      // Store result
      const updateResult = await aiResultsCol.updateOne(
        { user_id: 'public', lead_id: testLead._id },
        {
          $set: {
            user_id: 'public',
            lead_id: testLead._id,
            lead_name: testLead.name,
            product: testLead.productInterested || testLead.product,
            score: scoring.score,
            ai_reasoning: scoring.reason,
            best_contact_time: scoring.bestContactTime || '',
            suggested_actions: scoring.suggestedActions || [],
            text_message_points: scoring.textMessagePoints || {},
            call_talking_points: scoring.callTalkingPoints || {},
            created_at: new Date(),
            updated_at: new Date()
          }
        },
        { upsert: true }
      );
      
      console.log('Database update result:', updateResult);
      
      res.json({ 
        success: true, 
        message: 'Test completed',
        cleared: clearResult.deletedCount,
        scored: testLead.name,
        score: scoring.score
      });
      
    } catch (e: any) {
      console.error('Test error:', e);
      res.status(500).json({ error: 'Test failed: ' + e.message });
    }
  });

  // Clear old heuristic scoring data
  app.post('/api/ai/clear-heuristic-data', requireVerified, async (req, res) => {
    try {
      console.log('Clearing heuristic data...');
      const db = await getMongoDb();
      const aiResultsCol = db.collection('ai_scoring_results');
      
      // First, check what records exist
      const existingRecords = await aiResultsCol.find({}).toArray();
      console.log('Existing AI scoring records:', existingRecords.length);
      
      // Delete all records with heuristic fallback reasoning
      const result = await aiResultsCol.deleteMany({
        ai_reasoning: { $regex: /Heuristic fallback/i }
      });
      
      console.log('Deleted heuristic records:', result.deletedCount);
      
      res.json({ 
        success: true, 
        deletedCount: result.deletedCount,
        message: `Cleared ${result.deletedCount} heuristic scoring records`
      });
    } catch (e) {
      console.error('Error clearing heuristic data:', e);
      res.status(500).json({ error: 'Failed to clear heuristic data' });
    }
  });

  // AI Lead Scoring Batch Endpoint (refactored to accept full lead data)
  app.post('/api/ai/score-leads-batch', requireVerified, async (req, res) => {
    try {
      console.log('Batch scoring endpoint called');
      const { user_id, leads } = req.body;
      
      console.log('Request data:', { user_id, leadsCount: leads?.length });
      
      if (!user_id || !leads || !Array.isArray(leads)) {
        console.log('Invalid request parameters');
        return res.status(400).json({ 
          success: false,
          error: 'Invalid request parameters' 
        });
      }

      // Score each lead
      const { scoreLeadWithAI } = await import('./ai');
      const scoringResults: any[] = [];
      const errors: any[] = [];
      const db = await getMongoDb();
      const aiResultsCol = db.collection('ai_scoring_results');

      for (const lead of leads) {
        try {
          const scoring = await scoreLeadWithAI(lead);

          // Sanitize and validate data
          let actions = scoring.suggestedActions;
          if (!Array.isArray(actions)) {
            actions = typeof actions === 'string' ? [actions] : [];
          }
          actions = actions.map(String);

          let bestContactTime = scoring.bestContactTime;
          if (bestContactTime && !isNaN(Date.parse(bestContactTime))) {
            bestContactTime = new Date(bestContactTime).toISOString();
          } else {
            bestContactTime = '';
          }
          let textMessagePoints = scoring.textMessagePoints;
          if (textMessagePoints) {
            textMessagePoints = JSON.parse(JSON.stringify(textMessagePoints));
          }
          let callTalkingPoints = scoring.callTalkingPoints;
          if (callTalkingPoints) {
            callTalkingPoints = JSON.parse(JSON.stringify(callTalkingPoints));
          }

          // Store scoring results in MongoDB ai_scoring_results collection
          // Use upsert to replace existing scoring for the same user and lead
          console.log(`Storing scoring result for lead ${lead.id}:`, {
            score: scoring.score,
            reason: scoring.reason.substring(0, 50) + '...'
          });
          
          const updateResult = await aiResultsCol.updateOne(
            { user_id, lead_id: lead.id },
            {
              $set: {
                user_id,
                lead_id: lead.id,
                lead_name: lead.name,
                product: lead.productInterested || lead.product,
                score: scoring.score,
                ai_reasoning: scoring.reason,
                best_contact_time: bestContactTime || '',
                suggested_actions: actions,
                text_message_points: textMessagePoints,
                call_talking_points: callTalkingPoints,
                created_at: new Date(),
                updated_at: new Date()
              }
            },
            { upsert: true }
          );
          
          console.log(`Database update result for lead ${lead.id}:`, {
            matchedCount: updateResult.matchedCount,
            modifiedCount: updateResult.modifiedCount,
            upsertedCount: updateResult.upsertedCount
          });

          scoringResults.push({
            id: lead.id,
            name: lead.name,
            score: scoring.score,
            reason: scoring.reason,
            bestContactTime: bestContactTime || '',
            suggestedActions: actions,
            textMessagePoints: textMessagePoints,
            callTalkingPoints: callTalkingPoints
          });
        } catch (leadError) {
          console.error('Error scoring lead:', lead.id, leadError);
          errors.push({
            lead_id: lead.id,
            error: (leadError as Error).message || 'Failed to score lead'
          });
        }
      }

      res.json({ 
        success: true, 
        message: 'Leads scored successfully',
        results: scoringResults,
        errors: errors.length > 0 ? errors : undefined
      });
    } catch (error) {
      console.error('Error in batch scoring:', error);
      res.status(500).json({ 
        success: false,
        error: (error as Error).message || 'Failed to score leads'
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
