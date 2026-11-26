import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingPageView } from '../components/LandingPageView';
import { MobileSignOnView } from '../components/MobileSignOnView';
import { OnboardingWizardModal } from '../components/OnboardingWizardModal';
import { OverviewView } from '../components/OverviewView';
import { SiteRegisterView } from '../components/SiteRegisterView';
import { INITIAL_OHS_STORE } from '../data/seedData';
import * as pdfLoader from '../utils/pdfLoader';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_QR'),
  },
}));

describe('Interactive WHS UI Flows', () => {
  const site = INITIAL_OHS_STORE.sites[0];
  const branding = INITIAL_OHS_STORE.branding;
  const siteSignOns = INITIAL_OHS_STORE.signOns.filter((s) => s.siteId === site.id);
  const siteHazards = INITIAL_OHS_STORE.hazards.filter((h) => h.siteId === site.id);

  it('enforces APP 5 privacy consent on Mobile QR Sign-On and hides full muster roll on Sign-Out lookup', () => {
    const onSignIn = vi.fn();
    const onSignOut = vi.fn();
    const onNotify = vi.fn();

    render(
      <MobileSignOnView
        site={site}
        branding={branding}
        signOns={siteSignOns}
        onSignInWorker={onSignIn}
        onSignOutWorker={onSignOut}
        onOpenInduction={vi.fn()}
        onExitMobileMode={vi.fn()}
        onNotify={onNotify}
      />
    );

    // Fill worker details and PPE check, leaving APP 5 consent unchecked
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Jordan Patel/i), {
      target: { value: 'Alex Mercer' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Apex Electrical/i), {
      target: { value: 'Mercer Trades Pty Ltd' },
    });

    const ppeCheckbox = screen.getByRole('checkbox', { name: /fit for work/i });
    fireEvent.click(ppeCheckbox);

    const submitBtn = screen.getByRole('button', { name: new RegExp(`Sign On to ${site.projectCode}`, 'i') });
    expect(submitBtn).toBeDisabled();

    // Accept APP 5 Privacy Collection Notice
    const privacyCheckbox = screen.getByRole('checkbox', { name: /Privacy Act 1988/i });
    fireEvent.click(privacyCheckbox);
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onSignIn.mock.calls[0][0]).toMatchObject({
      workerName: 'Alex Mercer',
      company: 'Mercer Trades Pty Ltd',
      privacyConsentAccepted: true,
    });

    // Switch to Sign Out tab — muster roll must be privacy-protected until >= 3 chars typed
    const activeWorker = siteSignOns.find((s) => s.signedOutAt === null)!;
    expect(activeWorker).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^Sign Out \(/i }));
    expect(screen.queryByText(activeWorker.workerName)).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Type your full name or IND #/i);
    fireEvent.change(searchInput, { target: { value: activeWorker.workerName.slice(0, 2) } });
    expect(screen.queryByText(activeWorker.workerName)).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: activeWorker.workerName.slice(0, 4) } });
    expect(screen.getByText(activeWorker.workerName)).toBeInTheDocument();
  });

  it('switches Australian WHS jurisdiction and exports Emergency & Hazards PDF from OverviewView', async () => {
    const onChangeJurisdiction = vi.fn();
    const onNotify = vi.fn();
    const pdfSpy = vi
      .spyOn(pdfLoader, 'exportSiteEmergencyAndHazardReportPdfAsync')
      .mockResolvedValue('prj-2026-114-emergency-plan-hazard-summary.pdf');

    render(
      <OverviewView
        site={site}
        branding={branding}
        incidents={INITIAL_OHS_STORE.incidents}
        hazards={siteHazards}
        inspections={INITIAL_OHS_STORE.inspections}
        swms={INITIAL_OHS_STORE.swms}
        sdsList={INITIAL_OHS_STORE.sdsList}
        signOns={siteSignOns}
        expiryAlerts={[]}
        floorPlanMarkers={[]}
        floorPlanImageUrl={null}
        onAddFloorPlanMarker={vi.fn()}
        onUpdateFloorPlanMarker={vi.fn()}
        onDeleteFloorPlanMarker={vi.fn()}
        onSetFloorPlanImage={vi.fn()}
        onNavigate={vi.fn()}
        onOpenNewIncident={vi.fn()}
        onOpenNewHazard={vi.fn()}
        onSelectIncident={vi.fn()}
        onSelectHazard={vi.fn()}
        onChangeJurisdiction={onChangeJurisdiction}
        onNotify={onNotify}
      />
    );

    const jurisdictionSelect = screen.getByLabelText(/Site Australian State or Territory Jurisdiction/i);
    fireEvent.change(jurisdictionSelect, { target: { value: 'VIC' } });
    expect(onChangeJurisdiction).toHaveBeenCalledWith(site.id, 'VIC');

    const exportBtn = screen.getByRole('button', { name: /Emergency & Hazards PDF/i });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(pdfSpy).toHaveBeenCalledTimes(1);
      expect(onNotify).toHaveBeenCalledWith(
        expect.stringContaining('prj-2026-114-emergency-plan-hazard-summary.pdf')
      );
    });
    pdfSpy.mockRestore();
  });

  it('requires APP 5 privacy acknowledgement on manual worker sign-in in SiteRegisterView', async () => {
    const onSignIn = vi.fn();
    const onNotify = vi.fn();

    render(
      <SiteRegisterView
        site={site}
        sites={INITIAL_OHS_STORE.sites}
        branding={branding}
        hazards={siteHazards}
        signOns={siteSignOns}
        onSignInWorker={onSignIn}
        onSignOutWorker={vi.fn()}
        onUpdateEmergencyPlan={vi.fn()}
        onPreviewMobileSignOn={vi.fn()}
        onNotify={onNotify}
      />
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Full name \*/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Full name \*/i), {
      target: { value: 'Samira Chen' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Company \/ Contractor \*/i), {
      target: { value: 'Apex Plastering' },
    });

    const signInBtn = screen.getByRole('button', { name: /Sign In Worker/i });
    expect(signInBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /APP 5 Privacy Acknowledgement/i }));
    expect(signInBtn).not.toBeDisabled();

    fireEvent.click(signInBtn);
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onSignIn.mock.calls[0][0]).toMatchObject({
      workerName: 'Samira Chen',
      privacyConsentAccepted: true,
    });
  });

  it('toggles monthly vs annual AUD pricing and triggers commercial CTAs in LandingPageView', () => {
    const onStartTrial = vi.fn();
    const onExploreDemo = vi.fn();
    const onOpenLegal = vi.fn();

    render(
      <LandingPageView
        isAuthenticated={false}
        onStartTrial={onStartTrial}
        onExploreDemo={onExploreDemo}
        onSignIn={vi.fn()}
        onOpenLegal={onOpenLegal}
      />
    );

    // Defaults to Annual (Save 20%) AUD pricing
    expect(screen.getByText('$103 AUD')).toBeInTheDocument();

    // Switch to Monthly pricing
    fireEvent.click(screen.getByRole('button', { name: /^Monthly$/i }));
    expect(screen.getByText('$129 AUD')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Explore Interactive Demo/i }));
    expect(onExploreDemo).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Terms of Service/i }));
    expect(onOpenLegal).toHaveBeenCalledWith('terms');

    fireEvent.click(screen.getByRole('button', { name: /Start 14-Day Trial — Trade Contractor/i }));
    expect(onStartTrial).toHaveBeenCalledWith('contractor', 'monthly');
  });

  it('completes the 3-step OnboardingWizardModal flow and launches a clean VIC site workspace', () => {
    const onComplete = vi.fn();
    const onNotify = vi.fn();

    render(
      <OnboardingWizardModal
        open={true}
        initialBranding={branding}
        onComplete={onComplete}
        onClose={vi.fn()}
        onNotify={onNotify}
      />
    );

    // Step 1: Company identity & VIC jurisdiction
    fireEvent.change(screen.getByLabelText(/Business \/ Legal Name/i), {
      target: { value: 'Southern Star Plastering Pty Ltd' },
    });
    fireEvent.change(screen.getByLabelText(/Primary State \/ Territory/i), {
      target: { value: 'VIC' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Next: First Job Site/i }));

    // Step 2: First live site
    fireEvent.change(screen.getByLabelText(/Job Site \/ Project Name/i), {
      target: { value: 'Southbank Commercial Tower — L9' },
    });
    fireEvent.change(screen.getByLabelText(/Street Address/i), {
      target: { value: '120 Southbank Blvd, Melbourne VIC 3006' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Generate Site Launch Kit/i }));

    // Step 3: Verify WorkSafe Victoria hotline & launch workspace
    expect(screen.getByText(/WorkSafe Victoria — 13 23 60/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Launch Clean Production Workspace/i }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].branding.companyName).toBe(
      'Southern Star Plastering Pty Ltd'
    );
    expect(onComplete.mock.calls[0][0].initialSite).toMatchObject({
      name: 'Southbank Commercial Tower — L9',
      jurisdiction: 'VIC',
    });
  });
});

