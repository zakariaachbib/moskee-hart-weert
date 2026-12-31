import WachtwoordInstellen from "@/pages/WachtwoordInstellen";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useEffect } from "react";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (typeof (window as any).gtag === 'function') {
      (window as any).gtag('event', 'page_view', { page_path: pathname });
    }
  }, [pathname]);
  return null;
}
import { AuthProvider } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import HomePage from "@/pages/HomePage";
import OverOns from "@/pages/OverOns";
import Gebedstijden from "@/pages/Gebedstijden";
import Activiteiten from "@/pages/Activiteiten";
import Vrijwilliger from "@/pages/Vrijwilliger";
import Doneren from "@/pages/Doneren";
import Contact from "@/pages/Contact";
import WordLid from "@/pages/WordLid";
import Onderwijs from "@/pages/Onderwijs";
import Inschrijving from "@/pages/Inschrijving";
import Media from "@/pages/Media";
import Preken from "@/pages/Preken";
import PrekenUpload from "@/pages/PrekenUpload";
import Bekeerlingen from "@/pages/Bekeerlingen";
import BekeerlingenPortaal from "@/pages/BekeerlingenPortaal";
import Bedankt from "@/pages/Bedankt";
import WordDrager from "@/pages/WordDrager";
import AdminLogin from "@/pages/AdminLogin";
import Login from "@/pages/Login";
import AdminOverview from "@/pages/admin/AdminOverview";
import AdminActiviteiten from "@/pages/admin/AdminActiviteiten";
import AdminBerichten from "@/pages/admin/AdminBerichten";
import AdminLeden from "@/pages/admin/AdminLeden";
import AdminDonaties from "@/pages/admin/AdminDonaties";
import AdminPreken from "@/pages/admin/AdminPreken";
import AdminBekeerlingen from "@/pages/admin/AdminBekeerlingen";
import AdminCrowdfunding from "@/pages/admin/AdminCrowdfunding";
import AdminCursussen from "@/pages/admin/AdminCursussen";
import AdminCursusNiveaus from "@/pages/admin/AdminCursusNiveaus";
import AdminCursusLessen from "@/pages/admin/AdminCursusLessen";
import AdminCursusVideos from "@/pages/admin/AdminCursusVideos";
import AdminCursusQuizzen from "@/pages/admin/AdminCursusQuizzen";
import AdminCursusCertificaten from "@/pages/admin/AdminCursusCertificaten";
import AdminCursusVoortgang from "@/pages/admin/AdminCursusVoortgang";
import AdminBekijkAls from "@/pages/admin/AdminBekijkAls";
import AdminBeheerders from "@/pages/admin/AdminBeheerders";
import CrowdfundingOverview from "@/pages/CrowdfundingOverview";
import CrowdfundingProject from "@/pages/CrowdfundingProject";
import Reservering from "@/pages/Reservering";
import AdminReserveringen from "@/pages/admin/AdminReserveringen";
import AdminAgenda from "./pages/admin/AdminAgenda";
import BeheerderAgenda from "./pages/beheerder/BeheerderAgenda";
import AdminRondleidingen from "@/pages/admin/AdminRondleidingen";
import BeheerderOverview from "@/pages/beheerder/BeheerderOverview";
import BeheerderReserveringen from "@/pages/beheerder/BeheerderReserveringen";
import BeheerderRondleidingen from "@/pages/beheerder/BeheerderRondleidingen";
import BeheerderBerichten from "@/pages/beheerder/BeheerderBerichten";
import BeheerderLeden from "@/pages/beheerder/BeheerderLeden";
import BeheerderWachtwoord from "@/pages/beheerder/BeheerderWachtwoord";
import NotFound from "@/pages/NotFound";
import CursusOverzicht from "@/pages/CursusOverzicht";
import CursusDetail from "@/pages/CursusDetail";
import CursusLes from "@/pages/CursusLes";
import CursusQuiz from "@/pages/CursusQuiz";
import CursusCertificaat from "@/pages/CursusCertificaat";
import EduProtectedRoute from "@/components/education/EduProtectedRoute";
import EduAdminDashboard from "@/pages/education/EduAdminDashboard";
import EduAdminOverview from "@/pages/education/EduAdminOverview";
import EduChangeLog from "@/pages/education/EduChangeLog";
import EduAttendance from "@/pages/education/EduAttendance";
import UserManagement from "@/pages/education/UserManagement";
import ManagementDashboard from "@/pages/education/ManagementDashboard";
import TeacherDashboard from "@/pages/education/TeacherDashboard";
import StudentDashboard from "@/pages/education/StudentDashboard";
import ClassManagement from "@/pages/education/ClassManagement";
import EnrollmentManagement from "@/pages/education/EnrollmentManagement";
import AttendanceManagement from "@/pages/education/AttendanceManagement";
import AssignmentsOverview from "@/pages/education/AssignmentsOverview";
import DocumentManagement from "@/pages/education/DocumentManagement";
import AcademicCalendar from "@/pages/education/AcademicCalendar";
import ReportsManagement from "@/pages/education/ReportsManagement";
import AnnouncementsManagement from "@/pages/education/AnnouncementsManagement";
import RegistrationsManagement from "@/pages/education/RegistrationsManagement";
import TenantTeamManagement from "@/pages/education/TenantTeamManagement";
import ContactDirectory from "@/pages/education/ContactDirectory";
import { TenantProvider } from "@/hooks/useTenant";

const queryClient = new QueryClient();

const App = () => (
  <LanguageProvider>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <TenantProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            {/* Admin routes */}
            <Route path="/admin" element={<AdminOverview />} />
            <Route path="/admin/activiteiten" element={<AdminActiviteiten />} />
            <Route path="/admin/berichten" element={<AdminBerichten />} />
            <Route path="/admin/leden" element={<AdminLeden />} />
            <Route path="/admin/donaties" element={<AdminDonaties />} />
            <Route path="/admin/preken" element={<AdminPreken />} />
            <Route path="/admin/bekeerlingen" element={<AdminBekeerlingen />} />
            <Route path="/admin/crowdfunding" element={<AdminCrowdfunding />} />
            <Route path="/admin/reserveringen" element={<AdminReserveringen />} />
            <Route path="/admin/rondleidingen" element={<AdminRondleidingen />} />
            <Route path="/admin/agenda" element={<AdminAgenda />} />
            <Route path="/admin/cursussen" element={<AdminCursussen />} />
            <Route path="/admin/cursussen/niveaus" element={<AdminCursusNiveaus />} />
            <Route path="/admin/cursussen/lessen" element={<AdminCursusLessen />} />
            <Route path="/admin/cursussen/videos" element={<AdminCursusVideos />} />
            <Route path="/admin/cursussen/quizzen" element={<AdminCursusQuizzen />} />
            <Route path="/admin/cursussen/certificaten" element={<AdminCursusCertificaten />} />
            <Route path="/admin/cursussen/voortgang" element={<AdminCursusVoortgang />} />
            <Route path="/admin/bekijk-als" element={<AdminBekijkAls />} />
            <Route path="/admin/beheerders" element={<AdminBeheerders />} />

            {/* Beperkt beheerder routes */}
            <Route path="/beheerder" element={<BeheerderOverview />} />
            <Route path="/beheerder/reserveringen" element={<BeheerderReserveringen />} />
            <Route path="/beheerder/rondleidingen" element={<BeheerderRondleidingen />} />
            <Route path="/beheerder/agenda" element={<BeheerderAgenda />} />
            <Route path="/beheerder/berichten" element={<BeheerderBerichten />} />
            <Route path="/beheerder/leden" element={<BeheerderLeden />} />
            <Route path="/beheerder/wachtwoord" element={<BeheerderWachtwoord />} />
            <Route path="/login" element={<Login />} />
            <Route path="/wachtwoord-instellen" element={<WachtwoordInstellen />} />

            {/* Education routes */}
            <Route path="/education/admin" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><EduAdminOverview /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/gebruikers" element={<EduProtectedRoute allowedRoles={["admin"]} superAdminOnly><EduAdminDashboard><UserManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/klassen" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><ClassManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/inschrijvingen" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><EnrollmentManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/aanmeldingen" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]}><EduAdminDashboard><RegistrationsManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/team" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><TenantTeamManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/contacten" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]}><EduAdminDashboard><ContactDirectory /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/aanwezigheid" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]}><EduAdminDashboard><EduAttendance /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/logboek" element={<EduProtectedRoute allowedRoles={["admin"]} superAdminOnly><EduAdminDashboard><EduChangeLog /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/aanwezigheid" element={<EduProtectedRoute allowedRoles={["admin", "education_management", "teacher"]} superAdminOnly><EduAdminDashboard><AttendanceManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/opdrachten" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><AssignmentsOverview /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/documenten" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><DocumentManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/kalender" element={<EduProtectedRoute allowedRoles={["admin", "education_management", "teacher"]} superAdminOnly><EduAdminDashboard><AcademicCalendar /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/rapportages" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><ReportsManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/admin/mededelingen" element={<EduProtectedRoute allowedRoles={["admin", "education_management", "teacher"]} superAdminOnly><EduAdminDashboard><AnnouncementsManagement /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/management" element={<EduProtectedRoute allowedRoles={["admin", "education_management"]} superAdminOnly><EduAdminDashboard><ManagementDashboard /></EduAdminDashboard></EduProtectedRoute>} />
            <Route path="/education/teacher" element={<EduProtectedRoute allowedRoles={["admin", "teacher"]}><TeacherDashboard /></EduProtectedRoute>} />
            <Route path="/education/student" element={<EduProtectedRoute allowedRoles={["admin", "student"]}><StudentDashboard /></EduProtectedRoute>} />

            {/* Public routes */}
            <Route path="/" element={<Layout><HomePage /></Layout>} />
            <Route path="/over-ons" element={<Layout><OverOns /></Layout>} />
            <Route path="/gebedstijden" element={<Layout><Gebedstijden /></Layout>} />
            <Route path="/activiteiten" element={<Layout><Activiteiten /></Layout>} />
            <Route path="/activiteiten/vrijwilliger" element={<Layout><Vrijwilliger /></Layout>} />
            <Route path="/vrijwilliger" element={<Layout><Vrijwilliger /></Layout>} />
            <Route path="/doneren" element={<Layout><Doneren /></Layout>} />
            <Route path="/contact" element={<Layout><Contact /></Layout>} />
            <Route path="/word-lid" element={<Layout><WordLid /></Layout>} />
            <Route path="/word-drager" element={<Layout><WordDrager /></Layout>} />
            <Route path="/wordlid" element={<Navigate to="/word-lid" replace />} />
            <Route path="/worddrager" element={<Navigate to="/word-drager" replace />} />
            <Route path="/onderwijs" element={<Layout><Onderwijs /></Layout>} />
            <Route path="/onderwijs/inschrijving" element={<Layout><Inschrijving /></Layout>} />
            <Route path="/media" element={<Layout><Media /></Layout>} />
            <Route path="/preken" element={<Layout><Preken /></Layout>} />
            <Route path="/preken-upload" element={<PrekenUpload />} />
            <Route path="/bekeerlingen" element={<Layout><Bekeerlingen /></Layout>} />
            <Route path="/bekeerlingen-portaal" element={<BekeerlingenPortaal />} />
            <Route path="/crowdfunding" element={<Layout><CrowdfundingOverview /></Layout>} />
            <Route path="/crowdfunding/:slug" element={<Layout><CrowdfundingProject /></Layout>} />
            <Route path="/reservering" element={<Layout><Reservering /></Layout>} />
            <Route path="/cursussen" element={<Layout><CursusOverzicht /></Layout>} />
            <Route path="/cursussen/:slug" element={<Layout><CursusDetail /></Layout>} />
            <Route path="/cursussen/:slug/les/:lessonId" element={<Layout><CursusLes /></Layout>} />
            <Route path="/cursussen/:slug/quiz/:quizId" element={<Layout><CursusQuiz /></Layout>} />
            <Route path="/cursussen/:slug/certificaat" element={<Layout><CursusCertificaat /></Layout>} />
            <Route path="/bedankt" element={<Layout><Bedankt /></Layout>} />
            <Route path="*" element={<Layout><NotFound /></Layout>} />
          </Routes>
        </BrowserRouter>
        </TenantProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
  </LanguageProvider>
);

export default App;
