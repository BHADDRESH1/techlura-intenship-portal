import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import Login from '../src/app/login/page';

// Mock the components
jest.mock('../src/components/Navbar', () => {
  return function DummyNavbar() {
    return <div data-testid="navbar">Navbar</div>;
  };
});

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter() {
    return {
      push: jest.fn(),
      refresh: jest.fn(),
    };
  },
}));


describe('Login Page', () => {
  it('renders the login form', () => {
    render(<Login />);
    
    // Check if Navbar is rendered
    expect(screen.getByTestId('navbar')).toBeInTheDocument();
    
    // Check if the heading is there
    expect(screen.getByRole('heading', { name: /Sign in to your account/i })).toBeInTheDocument();
    
    // Check if the email and password inputs are there
    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    
    // Check if the sign in button is there
    expect(screen.getByRole('button', { name: /Sign in/i })).toBeInTheDocument();
  });
});
