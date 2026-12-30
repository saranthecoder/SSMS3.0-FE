import { lazy, Suspense } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loader from './Loader';

const DisciplinaryBlockOverlay = lazy(() => import('./DisciplinaryBlockOverlay'));
const RulesRegulations = lazy(() => import('../pages/RulesRegulations'));

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <Loader text="Loading SRMS27..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === 'student') {
      return <Navigate to="/student" replace />;
    }
    return <Navigate to="/" replace />;
  }

  // Enforce disciplinary panel lockout for blocked students unless granted temporary 1-day access
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const hasTempAccessToday = Boolean(
    user.tempAccessDateStr && String(user.tempAccessDateStr).slice(0, 10) === todayIST
  );

  if (user.role === 'student' && user.isBlocked && !hasTempAccessToday) {
    if (location.pathname === '/rules-regulations') {
      return (
        <div className="min-h-screen bg-[#fafafa] dark:bg-slate-950 p-4 sm:p-6 lg:p-10">
          <Suspense fallback={<Loader text="Loading Rules & Regulations..." />}>
            <RulesRegulations />
          </Suspense>
        </div>
      );
    }
    return (
      <Suspense fallback={<Loader text="Loading notice..." />}>
        <DisciplinaryBlockOverlay />
      </Suspense>
    );
  }

  if (user.role === 'student' && !user.isProfileComplete && location.pathname !== '/student/setup') {
    return <Navigate to="/student/setup" replace />;
  }

  return children;
};

export default ProtectedRoute;
