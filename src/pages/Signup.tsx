import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Logo from '../components/layout/Logo';

const Signup: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const { signup } = useAuth();
  const navigate = useNavigate();
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    // Validation
    if (!name || !email || !password || !confirmPassword) {
      setError('Please fill in all fields');
      return;
    }
    
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    
    setIsLoading(true);
    
    try {
      await signup(name, email, password);
      // The signup function shows "Account created successfully! Please log in."
      navigate('/login');
    } catch (err) {
      setError('Failed to create an account. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <div className="flex min-h-[calc(100vh-6rem)] items-center pb-16 pt-6">
      <div className="container-custom w-full">
        <div className="mx-auto max-w-md">
          <div className="mb-8 text-center">
            <div className="mb-5 flex justify-center"><Logo size={56} /></div>
            <h1 className="text-3xl font-bold mb-2">Create Your Account</h1>
            <p className="text-text-light">
              Join SkinVision AI to monitor your skin health
            </p>
          </div>
          
          <div className="card p-6 sm:p-8">
            {error && (
              <div role="alert" className="mb-6 flex items-center rounded-tile border border-error/25 bg-error/10 p-3 text-error">
                <AlertCircle size={18} className="mr-2 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
            
            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-6">
                <label htmlFor="name" className="field-label">
                  Full Name
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                    <User size={18} className="text-text-light" aria-hidden="true" />
                  </div>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input pl-11"
                    placeholder="John Doe"
                    disabled={isLoading}
                  />
                </div>
              </div>
              
              <div className="mb-6">
                <label htmlFor="email" className="field-label">
                  Email Address
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                    <Mail size={18} className="text-text-light" aria-hidden="true" />
                  </div>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="input pl-11"
                    placeholder="your@email.com"
                    disabled={isLoading}
                  />
                </div>
              </div>
              
              <div className="mb-6">
                <label htmlFor="password" className="field-label">
                  Password
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                    <Lock size={18} className="text-text-light" aria-hidden="true" />
                  </div>
                  <input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    aria-describedby="password-help"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input pl-11"
                    placeholder="••••••••"
                    disabled={isLoading}
                  />
                </div>
                <p id="password-help" className="mt-1.5 mb-0 text-sm text-text-lighter">At least 6 characters.</p>
              </div>
              
              <div className="mb-6">
                <label htmlFor="confirmPassword" className="field-label">
                  Confirm Password
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                    <Lock size={18} className="text-text-light" aria-hidden="true" />
                  </div>
                  <input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="input pl-11"
                    placeholder="••••••••"
                    disabled={isLoading}
                  />
                </div>
              </div>
              
              <button
                type="submit"
                className="btn-primary w-full"
                disabled={isLoading}
              >
                {isLoading ? (
                  <LoadingSpinner size="small" color="white" />
                ) : (
                  'Sign Up'
                )}
              </button>
            </form>
            
            <div className="mt-6 border-t border-line pt-6 text-center">
              <p className="mb-0 text-text-light">
                Already have an account?{' '}
                <Link to="/login" className="font-semibold text-primary hover:text-primary-dark">
                  Log in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;