import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import { PreferencesProvider } from './contexts/PreferencesContext';
import Predict from './pages/Predict';

import Layout from './components/layout/Layout';

import Home from './pages/Home';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import AnalysisResult from './pages/AnalysisResult';
import Education from './pages/Education';
import Account from './pages/Account';
import AdminDashboard from './pages/admin/AdminDashboard';
import NotFound from './pages/NotFound';
import PrivateRoute from './components/auth/PrivateRoute';
import AdminRoute from './components/auth/AdminRoute';

function App() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <Router>
          <Toaster
            position="top-right"
            containerStyle={{ top: 92 }}
            toastOptions={{
              style: {
                background: 'rgb(var(--color-surface) / 0.95)',
                color: 'rgb(var(--color-text))',
                border: '1px solid rgb(var(--color-line))',
                borderRadius: '1rem',
                backdropFilter: 'blur(14px)',
              },
            }}
          />
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="login" element={<Login />} />
              <Route path="signup" element={<Signup />} />
              <Route path="education" element={<Education />} />

              {/* Protected routes */}
              <Route
                path="dashboard"
                element={
                  <PrivateRoute>
                    <Dashboard />
                  </PrivateRoute>
                }
              />
              <Route
                path="analysis/:id"
                element={
                  <PrivateRoute>
                    <AnalysisResult />
                  </PrivateRoute>
                }
              />
              <Route
                path="account"
                element={
                  <PrivateRoute>
                    <Account />
                  </PrivateRoute>
                }
              />
              <Route path="predict" element={<Predict />} />

              <Route
                path="admin"
                element={
                  <AdminRoute>
                    <AdminDashboard />
                  </AdminRoute>
                }
              />

              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Router>
      </AuthProvider>
    </PreferencesProvider>
  );
}

export default App;
