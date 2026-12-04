import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';

describe('Client Phase 1 Smoke Test', () => {
  it('renders the Blood Bank Management System shell', () => {
    render(<App />);
    expect(screen.getByText('Blood Bank Management System')).toBeInTheDocument();
    expect(screen.getByText(/O-/)).toBeInTheDocument();
  });
});
