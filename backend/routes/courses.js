const express = require('express');
const { body, validationResult } = require('express-validator');
const Course = require('../models/Course');
const User = require('../models/User');
const { auth, authorize, checkMembership, optionalAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      category,
      difficulty,
      search,
      instructor,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    let query = { isPublished: true };
    
    if (category) {
      query.category = { $regex: category, $options: 'i' };
    }
    
    if (difficulty) {
      query.difficulty = difficulty;
    }
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }
    
    if (instructor) {
      query.instructor = instructor;
    }

    if (req.user) {
      const userMembership = req.user.membershipType;
      const membershipLevels = { basic: 1, premium: 2, vip: 3 };
      query.requiredMembership = {
        $in: Object.keys(membershipLevels).filter(
          level => membershipLevels[level] <= membershipLevels[userMembership]
        )
      };
    } else {
      query.requiredMembership = 'basic';
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    const courses = await Course.find(query)
      .populate('instructor', 'firstName lastName avatar')
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .select('-modules.lessons.materials');

    const total = await Course.countDocuments(query);

    const coursesWithProgress = await Promise.all(
      courses.map(async (course) => {
        const courseObj = course.toObject();
        
        if (req.user) {
          const userCourse = req.user.courses.find(
            c => c.course.toString() === course._id.toString()
          );
          courseObj.userProgress = userCourse ? userCourse.progress : 0;
          courseObj.isEnrolled = !!userCourse;
        } else {
          courseObj.userProgress = 0;
          courseObj.isEnrolled = false;
        }
        
        return courseObj;
      })
    );

    res.json({
      courses: coursesWithProgress,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get courses error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/categories', async (req, res) => {
  try {
    const categories = await Course.distinct('category', { isPublished: true });
    res.json({ categories });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/my-courses', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate({
        path: 'courses.course',
        populate: {
          path: 'instructor',
          select: 'firstName lastName'
        }
      });

    const enrolledCourses = user.courses.map(enrollment => ({
      ...enrollment.course.toObject(),
      enrolledAt: enrollment.enrolledAt,
      progress: enrollment.progress,
      lastAccessedAt: enrollment.lastAccessedAt,
      completedLessons: enrollment.completedLessons
    }));

    res.json({ courses: enrolledCourses });
  } catch (error) {
    console.error('Get my courses error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate('instructor', 'firstName lastName avatar bio');

    if (!course || !course.isPublished) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const courseObj = course.toObject();

    if (req.user) {
      const userCourse = req.user.courses.find(
        c => c.course.toString() === course._id.toString()
      );
      courseObj.userProgress = userCourse ? userCourse.progress : 0;
      courseObj.isEnrolled = !!userCourse;
      courseObj.completedLessons = userCourse ? userCourse.completedLessons : [];
      
      if (!req.user.hasMembershipAccess(course.requiredMembership)) {
        courseObj.modules = courseObj.modules.map(module => ({
          ...module,
          lessons: module.lessons.filter(lesson => lesson.isPreview)
        }));
      }
    } else {
      courseObj.userProgress = 0;
      courseObj.isEnrolled = false;
      courseObj.completedLessons = [];
      courseObj.modules = courseObj.modules.map(module => ({
        ...module,
        lessons: module.lessons.filter(lesson => lesson.isPreview)
      }));
    }

    res.json({ course: courseObj });
  } catch (error) {
    console.error('Get course error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/enroll/:id', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course || !course.isPublished) {
      return res.status(404).json({ message: 'Course not found' });
    }

    if (!req.user.hasMembershipAccess(course.requiredMembership)) {
      return res.status(403).json({
        message: 'Membership upgrade required',
        requiredMembership: course.requiredMembership,
        currentMembership: req.user.membershipType
      });
    }

    const user = await User.findById(req.user._id);
    const existingEnrollment = user.courses.find(
      c => c.course.toString() === course._id.toString()
    );

    if (existingEnrollment) {
      return res.status(400).json({ message: 'Already enrolled in this course' });
    }

    user.courses.push({
      course: course._id,
      enrolledAt: new Date(),
      progress: 0,
      completedLessons: []
    });

    course.enrolledCount += 1;

    await Promise.all([user.save(), course.save()]);

    res.json({ message: 'Successfully enrolled in course' });
  } catch (error) {
    console.error('Course enrollment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/:courseId/lessons/:lessonId/complete', auth, async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;

    const user = await User.findById(req.user._id);
    const courseEnrollment = user.courses.find(
      c => c.course.toString() === courseId
    );

    if (!courseEnrollment) {
      return res.status(404).json({ message: 'Not enrolled in this course' });
    }

    if (!courseEnrollment.completedLessons.includes(lessonId)) {
      courseEnrollment.completedLessons.push(lessonId);
    }

    courseEnrollment.lastAccessedAt = new Date();

    const course = await Course.findById(courseId);
    const totalLessons = course.modules.reduce(
      (total, module) => total + module.lessons.length,
      0
    );
    
    courseEnrollment.progress = Math.round(
      (courseEnrollment.completedLessons.length / totalLessons) * 100
    );

    await user.save();

    res.json({
      message: 'Lesson marked as complete',
      progress: courseEnrollment.progress
    });
  } catch (error) {
    console.error('Complete lesson error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/', [
  auth,
  authorize('admin', 'mentor'),
  body('title').trim().isLength({ min: 1 }),
  body('description').trim().isLength({ min: 1 }),
  body('category').trim().isLength({ min: 1 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const courseData = {
      ...req.body,
      instructor: req.user._id
    };

    const course = new Course(courseData);
    await course.save();

    res.status(201).json({ course });
  } catch (error) {
    console.error('Create course error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/:id', [
  auth,
  authorize('admin', 'mentor')
], async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }

    if (req.user.role !== 'admin' && course.instructor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to edit this course' });
    }

    const updatedCourse = await Course.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('instructor', 'firstName lastName');

    res.json({ course: updatedCourse });
  } catch (error) {
    console.error('Update course error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/:id', [
  auth,
  authorize('admin')
], async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }

    await Course.findByIdAndDelete(req.params.id);

    await User.updateMany(
      { 'courses.course': req.params.id },
      { $pull: { courses: { course: req.params.id } } }
    );

    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    console.error('Delete course error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;