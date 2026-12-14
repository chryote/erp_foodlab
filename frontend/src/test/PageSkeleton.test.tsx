import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PageSkeleton } from '@/components/PageSkeleton';

describe('PageSkeleton', () => {
  it('does not render conditional syntax as text on the admin skeleton', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard/admin/user-roles']}>
        <PageSkeleton />
      </MemoryRouter>
    );

    expect(screen.getByRole('status', { name: 'Memuat halaman' })).toHaveAttribute(
      'aria-busy',
      'true'
    );
    expect(container).not.toHaveTextContent(
      /\)\s*:\s*shape === 'attendance'\s*\?\s*\(/
    );
  });
});
