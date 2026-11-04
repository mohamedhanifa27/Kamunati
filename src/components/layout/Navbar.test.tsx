import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Navbar from './Navbar';

// Mock next/navigation
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn() }),
}));

// Mock theme store
vi.mock('../../store/themeStore', () => ({
  useThemeStore: () => ({ motionLevel: 'standard' }),
}));

describe('Navbar Component', () => {
  it('renders brand logo and action controls', () => {
    render(<Navbar />);
    expect(screen.getByAltText('Kamunati Logo')).toBeTruthy();
    expect(screen.getByLabelText('Search')).toBeTruthy();
    expect(screen.getByText('Sign out')).toBeTruthy();
  });

  it('renders category navigation items', () => {
    render(<Navbar />);
    expect(screen.getByText('Movies')).toBeTruthy();
    expect(screen.getByText('TV-Series')).toBeTruthy();
    expect(screen.getByText('Animes')).toBeTruthy();
    expect(screen.getByText('Categories')).toBeTruthy();
  });
});
