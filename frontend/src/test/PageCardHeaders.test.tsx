import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CdoPages from '../modules/cdo/pages/overview';
import { CMOOverviewPage } from '../modules/cmo/pages/overview';
import CfoArusKasPage from '../modules/cfo/pages/arus_kas';

describe('New flow page card headers', () => {
  it('uses the new CDO and CMO overview titles', () => {
    const cdo = render(<CdoPages />);
    expect(screen.getByText('CDO / Overview')).toBeInTheDocument();
    expect(screen.getByText('Overview')).toBeInTheDocument();
    cdo.unmount();

    render(<CMOOverviewPage />);
    expect(screen.getByText('CMO / Overview')).toBeInTheDocument();
    expect(screen.getByText('Overview')).toBeInTheDocument();
  });

  it('uses the new CFO breadcrumb and removes the placeholder subtitle', () => {
    render(<CfoArusKasPage />);
    expect(screen.getByText('CFO / Arus kas')).toBeInTheDocument();
    expect(screen.getByText('Arus kas')).toBeInTheDocument();
    expect(
      screen.queryByText('Halaman ini disiapkan sebagai placeholder untuk menu ini.')
    ).not.toBeInTheDocument();
  });
});
