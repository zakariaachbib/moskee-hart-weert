CREATE OR REPLACE FUNCTION public.is_enrolled_in_class(_user_id uuid, _class_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.enrollments
       WHERE class_id = _class_id AND student_id = _user_id AND status = 'active')
$function$;

CREATE OR REPLACE FUNCTION public.is_enrolled_in_course(_user_id uuid, _course_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.course_enrollments e
       JOIN public.courses c ON c.id = e.course_id
       WHERE e.student_id = _user_id AND e.course_id = _course_id AND c.is_published)
$function$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.classes WHERE id = _class_id AND teacher_id = _user_id)
$function$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(_user_id uuid, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (NOT public.is_api_caller() OR coalesce(_user_id = auth.uid(), false))
     AND public.is_account_active(_user_id)
     AND EXISTS (SELECT 1 FROM public.edu_tenant_members WHERE user_id = _user_id AND tenant_id = _tenant_id)
$function$;

ALTER POLICY "Users can update own profile" ON public.profiles
  USING (id = auth.uid() AND is_active)
  WITH CHECK (id = auth.uid() AND is_active);

ALTER POLICY "Users can upload own avatar" ON storage.objects
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active));

ALTER POLICY "Users can update own avatar" ON storage.objects
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active));

DROP TRIGGER IF EXISTS stamp_created_at ON public.education_registrations;
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.education_registrations
  FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();

DROP TRIGGER IF EXISTS stamp_created_at ON public.volunteer_applications;
CREATE TRIGGER stamp_created_at BEFORE INSERT ON public.volunteer_applications
  FOR EACH ROW EXECUTE FUNCTION public.stamp_created_at();