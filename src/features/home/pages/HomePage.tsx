import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { HomeArchitectureSection } from '@/features/home/components/HomeArchitectureSection';
import { HomeCapabilityMarquee } from '@/features/home/components/HomeCapabilityMarquee';
import { HomeCtaSection } from '@/features/home/components/HomeCtaSection';
import { HomeFeaturesSection } from '@/features/home/components/HomeFeaturesSection';
import { HomeFeedbackSection } from '@/features/home/components/HomeFeedbackSection';
import { HomeFooter } from '@/features/home/components/HomeFooter';
import { HomeHeroSection } from '@/features/home/components/HomeHeroSection';
import { HomeNavbar } from '@/features/home/components/HomeNavbar';
import { HomeWorkflowSection } from '@/features/home/components/HomeWorkflowSection';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { toggleTheme } from '@/features/studio/store/editorUiSlice';

export function HomePage() {
  const dispatch = useAppDispatch();
  const { hash } = useLocation();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);

  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hash]);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface overflow-x-clip">
      <HomeNavbar
        isAuthenticated={isAuthenticated}
        user={user}
        theme={theme}
        onToggleTheme={() => dispatch(toggleTheme())}
      />

      <main className="flex-1">
        <HomeHeroSection isAuthenticated={isAuthenticated} />
        <HomeCapabilityMarquee />
        <HomeFeaturesSection />
        <HomeWorkflowSection />
        <HomeArchitectureSection />
        <HomeFeedbackSection initialName={user?.name} initialEmail={user?.email} />
        <HomeCtaSection isAuthenticated={isAuthenticated} />
      </main>

      <HomeFooter isAuthenticated={isAuthenticated} />
    </div>
  );
}
