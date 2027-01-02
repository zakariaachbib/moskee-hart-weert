-- Helpers (not callable through the API; only used inside other functions)
CREATE OR REPLACE FUNCTION public.is_api_caller()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(current_setting('role', true), '') IN ('anon', 'authenticated')
      OR coalesce(auth.role(), '') IN ('anon', 'authenticated')
$$;

CREATE OR REPLACE FUNCTION public.is_account_active(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND is_active = false)
$$;

REVOKE ALL ON FUNCTION public.is_api_caller() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_account_active(uuid) FROM PUBLIC, anon, authenticated;

-- Role checks: signed-in users and visitors may only ask about themselves; deactivated accounts hold no rights
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.has_edu_role(_user_id uuid, _role edu_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.edu_user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.get_edu_role(_user_id uuid)
RETURNS edu_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.edu_user_roles
  WHERE user_id = _user_id
    AND (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
    AND public.is_account_active(_user_id)
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_convert_committee(_user_id uuid, _tenant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND (public.has_role(_user_id, 'admin'::app_role) OR EXISTS (
       SELECT 1 FROM public.convert_committee_members WHERE user_id = _user_id AND tenant_id = _tenant_id))
$$;

CREATE OR REPLACE FUNCTION public.is_enrolled_in_class(_user_id uuid, _class_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND EXISTS (SELECT 1 FROM public.enrollments
       WHERE class_id = _class_id AND student_id = _user_id AND status = 'active')
$$;

-- Unpublished courses stay closed, also for students who already have an enrollment row
CREATE OR REPLACE FUNCTION public.is_enrolled_in_course(_user_id uuid, _course_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND EXISTS (SELECT 1 FROM public.course_enrollments e
       JOIN public.courses c ON c.id = e.course_id
       WHERE e.student_id = _user_id AND e.course_id = _course_id AND c.is_published)
$$;

CREATE OR REPLACE FUNCTION public.is_enrolled_in_quiz(_user_id uuid, _quiz_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
    AND EXISTS (
      SELECT 1
      FROM public.course_quizzes cq
      LEFT JOIN public.course_modules cm ON cm.id = cq.module_id
      LEFT JOIN public.course_levels cl ON cl.id = cm.level_id
      WHERE cq.id = _quiz_id
        AND ((cq.course_id IS NOT NULL AND public.is_enrolled_in_course(_user_id, cq.course_id))
          OR (cq.module_id IS NOT NULL AND public.is_enrolled_in_course(_user_id, cl.course_id))))
$$;

-- Withdrawn students are no longer visible to their former teacher
CREATE OR REPLACE FUNCTION public.is_student_of_teacher(_student_id uuid, _teacher_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (NOT public.is_api_caller() OR coalesce(_teacher_id = auth.uid(), false))
     AND public.is_account_active(_teacher_id)
     AND EXISTS (SELECT 1 FROM public.enrollments e
       JOIN public.classes c ON c.id = e.class_id
       WHERE e.student_id = _student_id AND c.teacher_id = _teacher_id AND e.status <> 'dropped')
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.classes WHERE id = _class_id AND teacher_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(_user_id uuid, _tenant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.edu_tenant_members WHERE user_id = _user_id AND tenant_id = _tenant_id)
$$;

-- Unused by the app: no longer callable from outside
REVOKE EXECUTE ON FUNCTION public.get_student_classes(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_teacher_classes(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_activity(uuid, text, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- Only an active administrator may switch accounts on or off
CREATE OR REPLACE FUNCTION public.protect_profile_active()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active AND public.is_api_caller() THEN
    IF NOT (public.has_role(auth.uid(), 'admin'::app_role) OR (
        public.has_edu_role(auth.uid(), 'admin'::edu_role)
        AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id AND role = 'admin'::app_role))) THEN
      RAISE EXCEPTION 'Not authorized to change account status' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_profile_active BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_active();

-- The server decides when a public submission arrived
CREATE OR REPLACE FUNCTION public.stamp_created_at()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() THEN NEW.created_at := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.activity_requests FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.course_waitlist FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.contact_messages FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.facility_reservations FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.tour_requests FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();

-- Only staff can create a reservation or tour that is already approved
CREATE OR REPLACE FUNCTION public.force_pending_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() AND NOT coalesce(
       public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'beheerder'::app_role), false) THEN
    NEW.status := 'pending';
    NEW.admin_notes := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER force_pending_request BEFORE INSERT ON public.facility_reservations FOR EACH ROW EXECUTE FUNCTION public.force_pending_request();
CREATE TRIGGER force_pending_request BEFORE INSERT ON public.tour_requests FOR EACH ROW EXECUTE FUNCTION public.force_pending_request();

-- Record authorship comes from the signed-in user
CREATE OR REPLACE FUNCTION public.stamp_created_by()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() THEN
    IF TG_OP = 'INSERT' THEN NEW.created_by := auth.uid(); ELSE NEW.created_by := OLD.created_by; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_created_by BEFORE INSERT OR UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();
CREATE TRIGGER stamp_created_by BEFORE INSERT OR UPDATE ON public.convert_certificates FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();

CREATE OR REPLACE FUNCTION public.stamp_marked_by()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() THEN NEW.marked_by := auth.uid(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_marked_by BEFORE INSERT OR UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.stamp_marked_by();
CREATE TRIGGER stamp_marked_by BEFORE INSERT OR UPDATE ON public.edu_directory_attendance FOR EACH ROW EXECUTE FUNCTION public.stamp_marked_by();

-- Attendance always belongs to the pupil's own team, so the access rule checks the right team
CREATE OR REPLACE FUNCTION public.bind_directory_attendance_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() THEN
    NEW.tenant_id := (SELECT tenant_id FROM public.edu_directory_students WHERE id = NEW.student_id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER bind_directory_attendance_tenant BEFORE INSERT OR UPDATE ON public.edu_directory_attendance
  FOR EACH ROW EXECUTE FUNCTION public.bind_directory_attendance_tenant();

-- Teachers can only record attendance for pupils enrolled in their class
ALTER POLICY "Teachers can manage attendance for own classes" ON public.attendance
  WITH CHECK (public.is_teacher_of_class(auth.uid(), class_id) AND EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.class_id = attendance.class_id AND e.student_id = attendance.student_id AND e.status = 'active'));

-- Teachers see student work only while the student is not withdrawn
ALTER POLICY "Teachers can read submissions for own classes" ON public.submissions
  USING (EXISTS (
    SELECT 1 FROM public.assignments a
    JOIN public.enrollments e ON e.class_id = a.class_id
    WHERE a.id = submissions.assignment_id AND e.student_id = submissions.student_id
      AND e.status <> 'dropped' AND public.is_teacher_of_class(auth.uid(), a.class_id)));

-- Students cannot declare their own work reviewed
ALTER POLICY "Students can manage own submissions" ON public.submissions
  WITH CHECK (student_id = auth.uid() AND status <> 'reviewed');

-- No teacher screen reads student profiles; remove the direct read that exposed phone numbers
DROP POLICY "Teachers can read student profiles in their classes" ON public.profiles;

-- Students can only join published courses
ALTER POLICY "Students can enroll themselves" ON public.course_enrollments
  WITH CHECK (student_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.courses c WHERE c.id = course_enrollments.course_id AND c.is_published));

CREATE OR REPLACE FUNCTION public.stamp_enrolled_at()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() AND NOT coalesce(public.is_course_admin(auth.uid()), false) THEN NEW.enrolled_at := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_enrolled_at BEFORE INSERT ON public.course_enrollments FOR EACH ROW EXECUTE FUNCTION public.stamp_enrolled_at();

CREATE OR REPLACE FUNCTION public.stamp_issued_at()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_api_caller() AND NOT coalesce(public.is_course_admin(auth.uid()), false) THEN NEW.issued_at := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_issued_at BEFORE INSERT ON public.course_certificates FOR EACH ROW EXECUTE FUNCTION public.stamp_issued_at();

-- Quiz results are calculated from the submitted answers, never taken from the browser
CREATE OR REPLACE FUNCTION public.grade_quiz_attempt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _total integer; _correct integer; _passing integer;
BEGIN
  IF public.is_api_caller() THEN
    SELECT count(*), count(*) FILTER (WHERE NEW.answers ->> q.id::text = q.correct_option_index::text)
      INTO _total, _correct
      FROM public.quiz_questions q WHERE q.quiz_id = NEW.quiz_id;
    SELECT passing_score INTO _passing FROM public.course_quizzes WHERE id = NEW.quiz_id;
    NEW.score := CASE WHEN _total > 0 THEN round(100.0 * _correct / _total) ELSE 0 END;
    NEW.passed := _total > 0 AND NEW.score >= coalesce(nullif(_passing, 0), 80);
    NEW.attempted_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER grade_quiz_attempt BEFORE INSERT OR UPDATE ON public.student_quiz_attempts
  FOR EACH ROW EXECUTE FUNCTION public.grade_quiz_attempt();

REVOKE ALL ON FUNCTION public.protect_profile_active(), public.stamp_created_at(), public.force_pending_request(),
  public.stamp_created_by(), public.stamp_marked_by(), public.bind_directory_attendance_tenant(),
  public.stamp_enrolled_at(), public.stamp_issued_at(), public.grade_quiz_attempt() FROM PUBLIC, anon, authenticated;