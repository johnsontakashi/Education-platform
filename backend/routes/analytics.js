const express = require('express');
const User = require('../models/User');
const Course = require('../models/Course');
const { Subscription } = require('../models/Membership');
const { Payment } = require('../models/Payment');
const { MentoringSession } = require('../models/Mentoring');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/dashboard-stats', [auth, authorize('admin')], async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const dateFilter = {};
    if (startDate && endDate) {
      dateFilter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const [
      totalUsers,
      activeSubscriptions,
      totalCourses,
      totalRevenue,
      recentUsers,
      recentPayments,
      courseEnrollments,
      membershipDistribution,
      revenueByMonth
    ] = await Promise.all([
      User.countDocuments(dateFilter),
      Subscription.countDocuments({ status: 'active' }),
      Course.countDocuments({ isPublished: true }),
      Payment.aggregate([
        { $match: { status: 'completed', ...dateFilter } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      User.find(dateFilter)
        .select('firstName lastName email createdAt membershipType')
        .sort({ createdAt: -1 })
        .limit(10),
      Payment.find({ status: 'completed', ...dateFilter })
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(10),
      Course.aggregate([
        { $match: { isPublished: true } },
        { $project: { title: 1, enrolledCount: 1, category: 1 } },
        { $sort: { enrolledCount: -1 } },
        { $limit: 10 }
      ]),
      User.aggregate([
        { $group: { _id: '$membershipType', count: { $sum: 1 } } }
      ]),
      Payment.aggregate([
        { $match: { status: 'completed' } },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' }
            },
            revenue: { $sum: '$amount' },
            count: { $sum: 1 }
          }
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 12 }
      ])
    ]);

    res.json({
      overview: {
        totalUsers,
        activeSubscriptions,
        totalCourses,
        totalRevenue: totalRevenue[0]?.total || 0
      },
      recentUsers,
      recentPayments,
      topCourses: courseEnrollments,
      membershipDistribution,
      revenueByMonth: revenueByMonth.reverse()
    });
  } catch (error) {
    console.error('Analytics dashboard error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/user-analytics/:userId', [auth], async (req, res) => {
  try {
    const userId = req.params.userId;
    
    if (req.user.role !== 'admin' && req.user._id.toString() !== userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const user = await User.findById(userId).populate('courses.course', 'title category');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const [
      totalWatchTime,
      completedCourses,
      mentoringStats,
      learningStreak,
      monthlyProgress
    ] = await Promise.all([
      calculateTotalWatchTime(userId),
      user.courses.filter(course => course.progress >= 100).length,
      MentoringSession.aggregate([
        { $match: { student: user._id } },
        {
          $group: {
            _id: null,
            totalSessions: { $sum: 1 },
            completedSessions: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
            },
            averageRating: { $avg: '$rating.score' }
          }
        }
      ]),
      calculateLearningStreak(userId),
      calculateMonthlyProgress(userId)
    ]);

    res.json({
      user: {
        id: user._id,
        name: `${user.firstName} ${user.lastName}`,
        email: user.email,
        membershipType: user.membershipType,
        joinedAt: user.createdAt
      },
      stats: {
        enrolledCourses: user.courses.length,
        completedCourses,
        totalWatchTime,
        learningStreak,
        mentoring: mentoringStats[0] || {
          totalSessions: 0,
          completedSessions: 0,
          averageRating: 0
        }
      },
      courseProgress: user.courses.map(course => ({
        title: course.course.title,
        category: course.course.category,
        progress: course.progress,
        enrolledAt: course.enrolledAt,
        lastAccessed: course.lastAccessedAt
      })),
      monthlyProgress
    });
  } catch (error) {
    console.error('User analytics error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/course-analytics/:courseId', [auth, authorize('admin', 'mentor')], async (req, res) => {
  try {
    const courseId = req.params.courseId;
    const course = await Course.findById(courseId).populate('instructor', 'firstName lastName');
    
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }

    if (req.user.role === 'mentor' && course.instructor._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const [
      enrollmentStats,
      completionStats,
      lessonAnalytics,
      studentProgress,
      revenueStats
    ] = await Promise.all([
      User.aggregate([
        { $match: { 'courses.course': course._id } },
        { $unwind: '$courses' },
        { $match: { 'courses.course': course._id } },
        {
          $group: {
            _id: {
              year: { $year: '$courses.enrolledAt' },
              month: { $month: '$courses.enrolledAt' }
            },
            enrollments: { $sum: 1 }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ]),
      User.aggregate([
        { $match: { 'courses.course': course._id } },
        { $unwind: '$courses' },
        { $match: { 'courses.course': course._id } },
        {
          $group: {
            _id: null,
            totalEnrolled: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $gte: ['$courses.progress', 100] }, 1, 0] }
            },
            averageProgress: { $avg: '$courses.progress' }
          }
        }
      ]),
      calculateLessonAnalytics(courseId),
      User.find({ 'courses.course': courseId })
        .select('firstName lastName courses.$')
        .sort({ 'courses.progress': -1 })
        .limit(20),
      Payment.aggregate([
        { $match: { courseId: course._id, status: 'completed' } },
        { $group: { _id: null, totalRevenue: { $sum: '$amount' } } }
      ])
    ]);

    res.json({
      course: {
        id: course._id,
        title: course.title,
        instructor: course.instructor,
        category: course.category,
        publishedAt: course.createdAt
      },
      enrollment: enrollmentStats,
      completion: completionStats[0] || {
        totalEnrolled: 0,
        completed: 0,
        averageProgress: 0
      },
      lessons: lessonAnalytics,
      topStudents: studentProgress.map(student => ({
        name: `${student.firstName} ${student.lastName}`,
        progress: student.courses[0].progress,
        enrolledAt: student.courses[0].enrolledAt
      })),
      revenue: revenueStats[0]?.totalRevenue || 0
    });
  } catch (error) {
    console.error('Course analytics error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/track-event', auth, async (req, res) => {
  try {
    const { event, properties } = req.body;
    
    console.log('User event tracked:', {
      userId: req.user._id,
      event,
      properties,
      timestamp: new Date()
    });

    res.json({ message: 'Event tracked successfully' });
  } catch (error) {
    console.error('Event tracking error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/export-users', [auth, authorize('admin')], async (req, res) => {
  try {
    const users = await User.find({})
      .select('firstName lastName email membershipType membershipStatus createdAt lastLogin')
      .lean();

    const csvHeader = 'First Name,Last Name,Email,Membership Type,Status,Joined,Last Login\n';
    const csvData = users.map(user => 
      `${user.firstName},${user.lastName},${user.email},${user.membershipType},${user.membershipStatus},${user.createdAt},${user.lastLogin || 'Never'}`
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=users-export.csv');
    res.send(csvHeader + csvData);
  } catch (error) {
    console.error('Export users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

const calculateTotalWatchTime = async (userId) => {
  return 0;
};

const calculateLearningStreak = async (userId) => {
  return 0;
};

const calculateMonthlyProgress = async (userId) => {
  const user = await User.findById(userId);
  const currentDate = new Date();
  const monthsData = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
    const coursesInMonth = user.courses.filter(course => {
      const enrollDate = new Date(course.enrolledAt);
      return enrollDate.getMonth() === date.getMonth() && 
             enrollDate.getFullYear() === date.getFullYear();
    });

    monthsData.push({
      month: date.toISOString().substring(0, 7),
      coursesEnrolled: coursesInMonth.length,
      averageProgress: coursesInMonth.reduce((sum, course) => sum + course.progress, 0) / coursesInMonth.length || 0
    });
  }

  return monthsData;
};

const calculateLessonAnalytics = async (courseId) => {
  const course = await Course.findById(courseId);
  const lessons = [];

  course.modules.forEach((module, moduleIndex) => {
    module.lessons.forEach((lesson, lessonIndex) => {
      lessons.push({
        moduleIndex,
        lessonIndex,
        title: lesson.title,
        completions: 0,
        averageWatchTime: 0,
        dropoffRate: 0
      });
    });
  });

  return lessons;
};

module.exports = router;