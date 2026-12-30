import React from 'react';
import { Link } from 'react-router-dom';
import { Home, ArrowLeft } from 'lucide-react';

const NotFound: React.FC = () => {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="card w-full max-w-md text-center sm:p-10">
        <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center">
          <span className="lens-ring" aria-hidden="true" />
          <span className="lens-ring" aria-hidden="true" />
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 ring-1 ring-primary/25">
            <span className="font-display text-3xl font-bold text-primary">404</span>
          </span>
        </div>
        <h1 className="mb-3 text-3xl font-bold">Page Not Found</h1>
        <p className="mb-8 text-text-light">
          We couldn't find the page you're looking for. It might have been moved or doesn't exist.
        </p>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/" className="btn-primary">
            <Home size={16} aria-hidden="true" />
            Go to Home
          </Link>
          <button type="button" onClick={() => window.history.back()} className="btn-outline">
            <ArrowLeft size={16} aria-hidden="true" />
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
