const express = require('express');
const { body, validationResult } = require('express-validator');
const { MentoringSession, MentorProfile } = require('../models/Mentoring');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');
const sendEmail = require('../utils/sendEmail');

const router = express.Router();

router.get('/mentors', async (req, res) => {
  try {
    const { 
      specialization, 
      priceRange, 
      rating, 
      page = 1, 
      limit = 12,
      sortBy = 'rating.average',
      sortOrder = 'desc'
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    let query = { isAcceptingNewStudents: true };

    if (specialization) {
      query.specializations = { $in: [specialization] };
    }

    if (priceRange) {
      const [min, max] = priceRange.split('-').map(Number);
      query.hourlyRate = { $gte: min, $lte: max };
    }

    if (rating) {
      query['rating.average'] = { $gte: parseFloat(rating) };
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    const mentors = await MentorProfile.find(query)
      .populate('mentor', 'firstName lastName avatar email')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit));

    const total = await MentorProfile.countDocuments(query);

    res.json({
      mentors,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get mentors error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/mentors/:id', async (req, res) => {
  try {
    const mentor = await MentorProfile.findById(req.params.id)
      .populate('mentor', 'firstName lastName avatar email');

    if (!mentor) {
      return res.status(404).json({ message: 'Mentor not found' });
    }

    const recentSessions = await MentoringSession.find({
      mentor: mentor.mentor._id,
      status: 'completed'
    })
    .populate('student', 'firstName lastName')
    .sort({ createdAt: -1 })
    .limit(5);

    res.json({ 
      mentor,
      recentSessions: recentSessions.map(session => ({
        id: session._id,
        studentName: `${session.student.firstName} ${session.student.lastName}`,
        rating: session.rating?.score,
        feedback: session.rating?.feedback,
        completedAt: session.updatedAt
      }))
    });
  } catch (error) {
    console.error('Get mentor error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/mentor-availability/:mentorId', async (req, res) => {
  try {
    const { date } = req.query;
    const mentorProfile = await MentorProfile.findOne({ mentor: req.params.mentorId });
    
    if (!mentorProfile) {
      return res.status(404).json({ message: 'Mentor not found' });
    }

    const requestedDate = new Date(date);
    const dayOfWeek = requestedDate.getDay();

    const availability = mentorProfile.availability.filter(
      slot => slot.dayOfWeek === dayOfWeek && slot.isActive
    );

    const bookedSessions = await MentoringSession.find({
      mentor: req.params.mentorId,
      scheduledDate: {
        $gte: new Date(requestedDate.setHours(0, 0, 0, 0)),
        $lt: new Date(requestedDate.setHours(23, 59, 59, 999))
      },
      status: { $in: ['scheduled', 'completed'] }
    });

    const availableSlots = [];
    
    availability.forEach(slot => {
      const startTime = new Date(`${date}T${slot.startTime}`);
      const endTime = new Date(`${date}T${slot.endTime}`);
      
      for (let time = startTime; time < endTime; time.setHours(time.getHours() + 1)) {
        const slotStart = new Date(time);
        const slotEnd = new Date(time.getTime() + 60 * 60 * 1000);
        
        const isBooked = bookedSessions.some(session => {
          const sessionStart = new Date(session.scheduledDate);
          const sessionEnd = new Date(sessionStart.getTime() + session.duration * 60 * 1000);
          
          return (
            (slotStart >= sessionStart && slotStart < sessionEnd) ||
            (slotEnd > sessionStart && slotEnd <= sessionEnd) ||
            (slotStart <= sessionStart && slotEnd >= sessionEnd)
          );
        });
        
        if (!isBooked && slotStart > new Date()) {
          availableSlots.push({
            start: slotStart.toISOString(),
            end: slotEnd.toISOString(),
            available: true
          });
        }
      }
    });

    res.json({ availableSlots });
  } catch (error) {
    console.error('Get availability error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/book-session', [
  auth,
  body('mentorId').isMongoId(),
  body('scheduledDate').isISO8601(),
  body('duration').isInt({ min: 30, max: 180 }),
  body('title').optional().trim().isLength({ min: 1, max: 100 }),
  body('description').optional().trim().isLength({ max: 500 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { mentorId, scheduledDate, duration, title, description, type = 'video-call' } = req.body;

    const mentor = await User.findById(mentorId);
    if (!mentor || mentor.role !== 'mentor') {
      return res.status(404).json({ message: 'Mentor not found' });
    }

    const mentorProfile = await MentorProfile.findOne({ mentor: mentorId });
    if (!mentorProfile || !mentorProfile.isAcceptingNewStudents) {
      return res.status(400).json({ message: 'Mentor is not accepting new students' });
    }

    const sessionDate = new Date(scheduledDate);
    if (sessionDate <= new Date()) {
      return res.status(400).json({ message: 'Session must be scheduled in the future' });
    }

    const sessionEnd = new Date(sessionDate.getTime() + duration * 60 * 1000);
    const conflictingSession = await MentoringSession.findOne({
      mentor: mentorId,
      status: { $in: ['scheduled'] },
      $or: [
        {
          scheduledDate: { $lte: sessionDate },
          $expr: {
            $gte: [
              { $add: ['$scheduledDate', { $multiply: ['$duration', 60000] }] },
              sessionDate
            ]
          }
        },
        {
          scheduledDate: { $gte: sessionDate, $lt: sessionEnd }
        }
      ]
    });

    if (conflictingSession) {
      return res.status(400).json({ message: 'Time slot is not available' });
    }

    const session = new MentoringSession({
      student: req.user._id,
      mentor: mentorId,
      title: title || 'Mentoring Session',
      description,
      scheduledDate: sessionDate,
      duration,
      type,
      status: 'scheduled',
      price: mentorProfile.hourlyRate * (duration / 60)
    });

    await session.save();

    const populatedSession = await MentoringSession.findById(session._id)
      .populate('mentor', 'firstName lastName email')
      .populate('student', 'firstName lastName email');

    try {
      await sendEmail({
        to: mentor.email,
        subject: 'New Mentoring Session Booked',
        html: `
          <h2>New Session Booking</h2>
          <p>You have a new mentoring session booked:</p>
          <ul>
            <li><strong>Student:</strong> ${req.user.firstName} ${req.user.lastName}</li>
            <li><strong>Date:</strong> ${sessionDate.toLocaleDateString()}</li>
            <li><strong>Time:</strong> ${sessionDate.toLocaleTimeString()}</li>
            <li><strong>Duration:</strong> ${duration} minutes</li>
            <li><strong>Type:</strong> ${type}</li>
          </ul>
          <p>Please log in to your dashboard to confirm the session.</p>
        `
      });

      await sendEmail({
        to: req.user.email,
        subject: 'Mentoring Session Confirmation',
        html: `
          <h2>Session Booked Successfully</h2>
          <p>Your mentoring session has been booked:</p>
          <ul>
            <li><strong>Mentor:</strong> ${mentor.firstName} ${mentor.lastName}</li>
            <li><strong>Date:</strong> ${sessionDate.toLocaleDateString()}</li>
            <li><strong>Time:</strong> ${sessionDate.toLocaleTimeString()}</li>
            <li><strong>Duration:</strong> ${duration} minutes</li>
          </ul>
        `
      });
    } catch (emailError) {
      console.error('Email notification error:', emailError);
    }

    res.status(201).json({
      message: 'Session booked successfully',
      session: populatedSession
    });
  } catch (error) {
    console.error('Book session error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/my-sessions', auth, async (req, res) => {
  try {
    const { status, upcoming, past } = req.query;
    let query = {};

    if (req.user.role === 'mentor') {
      query.mentor = req.user._id;
    } else {
      query.student = req.user._id;
    }

    if (status) {
      query.status = status;
    }

    if (upcoming === 'true') {
      query.scheduledDate = { $gt: new Date() };
      query.status = 'scheduled';
    }

    if (past === 'true') {
      query.scheduledDate = { $lt: new Date() };
    }

    const sessions = await MentoringSession.find(query)
      .populate('mentor', 'firstName lastName avatar email')
      .populate('student', 'firstName lastName avatar email')
      .sort({ scheduledDate: -1 });

    res.json({ sessions });
  } catch (error) {
    console.error('Get my sessions error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/sessions/:id', [
  auth,
  body('status').optional().isIn(['scheduled', 'completed', 'canceled', 'no-show'])
], async (req, res) => {
  try {
    const session = await MentoringSession.findById(req.params.id);
    
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (
      session.mentor.toString() !== req.user._id.toString() &&
      session.student.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: 'Not authorized to modify this session' });
    }

    const updatedSession = await MentoringSession.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    )
    .populate('mentor', 'firstName lastName avatar')
    .populate('student', 'firstName lastName avatar');

    if (req.body.status === 'completed' && req.user.role === 'mentor') {
      const mentorProfile = await MentorProfile.findOne({ mentor: req.user._id });
      if (mentorProfile) {
        mentorProfile.totalSessions += 1;
        await mentorProfile.save();
      }
    }

    res.json({ session: updatedSession });
  } catch (error) {
    console.error('Update session error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/sessions/:id/rate', [
  auth,
  body('score').isInt({ min: 1, max: 5 }),
  body('feedback').optional().trim().isLength({ max: 500 })
], async (req, res) => {
  try {
    const { score, feedback } = req.body;
    
    const session = await MentoringSession.findById(req.params.id);
    
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.student.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only students can rate sessions' });
    }

    if (session.status !== 'completed') {
      return res.status(400).json({ message: 'Can only rate completed sessions' });
    }

    session.rating = { score, feedback };
    await session.save();

    const mentorProfile = await MentorProfile.findOne({ mentor: session.mentor });
    if (mentorProfile) {
      const allRatedSessions = await MentoringSession.find({
        mentor: session.mentor,
        'rating.score': { $exists: true }
      });

      const totalRating = allRatedSessions.reduce((sum, s) => sum + s.rating.score, 0);
      mentorProfile.rating.average = totalRating / allRatedSessions.length;
      mentorProfile.rating.count = allRatedSessions.length;
      await mentorProfile.save();
    }

    res.json({ message: 'Rating submitted successfully' });
  } catch (error) {
    console.error('Rate session error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/become-mentor', [
  auth,
  body('specializations').isArray({ min: 1 }),
  body('experience').trim().isLength({ min: 10 }),
  body('hourlyRate').isFloat({ min: 0 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const existingProfile = await MentorProfile.findOne({ mentor: req.user._id });
    if (existingProfile) {
      return res.status(400).json({ message: 'Mentor profile already exists' });
    }

    const mentorProfile = new MentorProfile({
      mentor: req.user._id,
      ...req.body
    });

    await mentorProfile.save();

    await User.findByIdAndUpdate(req.user._id, { role: 'mentor' });

    res.status(201).json({
      message: 'Mentor profile created successfully',
      profile: mentorProfile
    });
  } catch (error) {
    console.error('Become mentor error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;