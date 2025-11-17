import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import styled from 'styled-components';
import { motion } from 'framer-motion';
import {
  FaBook,
  FaClock,
  FaTrophy,
  FaCalendarAlt,
  FaPlay,
  FaUser,
  FaChartLine,
  FaBell
} from 'react-icons/fa';

import api from '../../services/api';
import StatsCard from '../../components/Dashboard/StatsCard';
import CourseCard from '../../components/Dashboard/CourseCard';
import RecentActivity from '../../components/Dashboard/RecentActivity';
import UpcomingSessions from '../../components/Dashboard/UpcomingSessions';
import ProgressChart from '../../components/Dashboard/ProgressChart';

const DashboardContainer = styled.div`
  padding: 2rem;
  max-width: 1400px;
  margin: 0 auto;
`;

const Header = styled.div`
  margin-bottom: 2rem;
`;

const WelcomeMessage = styled.h1`
  font-size: 2rem;
  color: ${props => props.theme.text};
  margin-bottom: 0.5rem;
`;

const Subtitle = styled.p`
  color: ${props => props.theme.textSecondary};
  font-size: 1.1rem;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1.5rem;
  margin-bottom: 2rem;
`;

const ContentGrid = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 2rem;
  
  @media (max-width: 968px) {
    grid-template-columns: 1fr;
  }
`;

const MainContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const Sidebar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const Section = styled.div`
  background: ${props => props.theme.cardBackground};
  padding: 1.5rem;
  border-radius: 12px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
`;

const SectionTitle = styled.h2`
  font-size: 1.3rem;
  color: ${props => props.theme.text};
  margin-bottom: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const CoursesGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1rem;
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 2rem;
  color: ${props => props.theme.textSecondary};
`;

const Dashboard = () => {
  const { user } = useSelector(state => state.auth);
  const [dashboardData, setDashboardData] = useState({
    stats: {
      enrolledCourses: 0,
      completedCourses: 0,
      totalWatchTime: 0,
      certificates: 0
    },
    recentCourses: [],
    upcomingSessions: [],
    recentActivity: [],
    progress: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      const [coursesRes, sessionsRes, activityRes] = await Promise.all([
        api.get('/courses/my-courses'),
        api.get('/mentoring/my-sessions'),
        api.get('/users/activity')
      ]);

      const courses = coursesRes.data.courses || [];
      const sessions = sessionsRes.data.sessions || [];
      const activity = activityRes.data.activities || [];

      const stats = {
        enrolledCourses: courses.length,
        completedCourses: courses.filter(course => course.progress >= 100).length,
        totalWatchTime: courses.reduce((total, course) => total + (course.watchTime || 0), 0),
        certificates: user.certificates?.length || 0
      };

      const recentCourses = courses
        .sort((a, b) => new Date(b.lastAccessedAt) - new Date(a.lastAccessedAt))
        .slice(0, 6);

      const upcomingSessions = sessions
        .filter(session => 
          session.status === 'scheduled' && 
          new Date(session.scheduledDate) > new Date()
        )
        .sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate))
        .slice(0, 5);

      const progress = courses.map(course => ({
        name: course.title,
        progress: course.progress || 0,
        color: getRandomColor()
      }));

      setDashboardData({
        stats,
        recentCourses,
        upcomingSessions,
        recentActivity: activity.slice(0, 10),
        progress
      });
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getRandomColor = () => {
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD'];
    return colors[Math.floor(Math.random() * colors.length)];
  };

  if (loading) {
    return (
      <DashboardContainer>
        <div>Loading dashboard...</div>
      </DashboardContainer>
    );
  }

  return (
    <DashboardContainer>
      <Header>
        <WelcomeMessage>
          Welcome back, {user?.firstName}! 👋
        </WelcomeMessage>
        <Subtitle>
          Ready to continue your learning journey?
        </Subtitle>
      </Header>

      <StatsGrid>
        <StatsCard
          icon={<FaBook />}
          title="Enrolled Courses"
          value={dashboardData.stats.enrolledCourses}
          color="#4ECDC4"
        />
        <StatsCard
          icon={<FaTrophy />}
          title="Completed"
          value={dashboardData.stats.completedCourses}
          color="#FFD93D"
        />
        <StatsCard
          icon={<FaClock />}
          title="Watch Time"
          value={`${Math.round(dashboardData.stats.totalWatchTime / 60)}h`}
          color="#FF6B6B"
        />
        <StatsCard
          icon={<FaTrophy />}
          title="Certificates"
          value={dashboardData.stats.certificates}
          color="#6C5CE7"
        />
      </StatsGrid>

      <ContentGrid>
        <MainContent>
          <Section>
            <SectionTitle>
              <FaPlay />
              Continue Learning
            </SectionTitle>
            {dashboardData.recentCourses.length > 0 ? (
              <CoursesGrid>
                {dashboardData.recentCourses.map((course, index) => (
                  <motion.div
                    key={course._id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <CourseCard course={course} />
                  </motion.div>
                ))}
              </CoursesGrid>
            ) : (
              <EmptyState>
                <p>No courses yet. Start by exploring our course catalog!</p>
              </EmptyState>
            )}
          </Section>

          <Section>
            <SectionTitle>
              <FaChartLine />
              Learning Progress
            </SectionTitle>
            <ProgressChart data={dashboardData.progress} />
          </Section>
        </MainContent>

        <Sidebar>
          <Section>
            <SectionTitle>
              <FaCalendarAlt />
              Upcoming Sessions
            </SectionTitle>
            <UpcomingSessions sessions={dashboardData.upcomingSessions} />
          </Section>

          <Section>
            <SectionTitle>
              <FaBell />
              Recent Activity
            </SectionTitle>
            <RecentActivity activities={dashboardData.recentActivity} />
          </Section>
        </Sidebar>
      </ContentGrid>
    </DashboardContainer>
  );
};

export default Dashboard;