DROP POLICY "Anyone can submit donation" ON public.donations;
DROP POLICY "Anyone can submit feedback" ON public.feedback;
DROP POLICY "Anyone can submit membership request" ON public.membership_requests;

ALTER POLICY "Anyone can submit contact message" ON public.contact_messages
WITH CHECK (
  length(btrim(naam)) BETWEEN 1 AND 200
  AND length(email) <= 320 AND position('@' in email) > 1
  AND length(btrim(onderwerp)) BETWEEN 1 AND 300
  AND length(bericht) <= 5000
);

ALTER POLICY "Iedereen kan een rondleiding aanvragen" ON public.tour_requests
WITH CHECK (
  length(btrim(naam)) BETWEEN 1 AND 200
  AND length(email) <= 320 AND position('@' in email) > 1
  AND length(coalesce(telefoon, '')) <= 50
  AND length(coalesce(tijd, '')) <= 20
  AND length(coalesce(bericht, '')) <= 5000
  AND status = 'pending'
  AND admin_notes IS NULL
);

ALTER POLICY "Anyone can join waitlist" ON public.course_waitlist
WITH CHECK (
  length(btrim(naam)) BETWEEN 1 AND 200
  AND length(email) <= 320 AND position('@' in email) > 1
  AND length(coalesce(telefoon, '')) <= 50
);

ALTER POLICY "Anyone can submit volunteer application" ON public.volunteer_applications
WITH CHECK (
  length(btrim(naam)) BETWEEN 1 AND 200
  AND leeftijd BETWEEN 12 AND 120
  AND length(email) <= 320 AND position('@' in email) > 1
  AND length(coalesce(telefoon, '')) <= 50
  AND (geslacht IS NULL OR geslacht IN ('man', 'vrouw'))
  AND length(btrim(achtergrond)) BETWEEN 1 AND 5000
  AND length(btrim(motivatie)) BETWEEN 1 AND 5000
  AND length(btrim(beschikbare_data)) BETWEEN 1 AND 5000
  AND status = 'pending'
  AND admin_notes IS NULL
);

ALTER POLICY "Anyone can submit activity request" ON public.activity_requests
WITH CHECK (
  length(btrim(naam)) BETWEEN 1 AND 200
  AND length(werkgroep) <= 200
  AND length(btrim(telefoon)) BETWEEN 1 AND 50
  AND length(email) <= 320 AND position('@' in email) > 1
  AND length(btrim(doel)) BETWEEN 1 AND 5000
  AND length(btrim(doelgroep)) BETWEEN 1 AND 200
  AND length(coalesce(grondslag, '')) <= 5000
  AND length(coalesce(verwacht_resultaat, '')) <= 5000
  AND length(btrim(activiteit_naam)) BETWEEN 1 AND 300
  AND length(btrim(categorie)) BETWEEN 1 AND 200
  AND length(btrim(omschrijving)) BETWEEN 1 AND 5000
  AND length(coalesce(tijdstip, '')) <= 20
  AND aantal_personen BETWEEN 0 AND 100000
  AND length(coalesce(locatie, '')) <= 200
  AND vrijwilligers_aantal BETWEEN 0 AND 100000
  AND length(btrim(vrijwilligers_status)) BETWEEN 1 AND 200
  AND length(coalesce(vrijwilligers_taken, '')) <= 5000
  AND length(coalesce(budget, '')) <= 500
  AND length(coalesce(opmerkingen, '')) <= 5000
  AND status = 'pending'
  AND admin_notes IS NULL
);

ALTER POLICY "Anyone can insert registrations" ON public.education_registrations
WITH CHECK (
  length(btrim(achternaam)) BETWEEN 1 AND 100
  AND length(btrim(voornamen)) BETWEEN 1 AND 100
  AND geslacht IN ('jongen', 'meisje')
  AND length(btrim(ouder_naam)) BETWEEN 1 AND 100
  AND length(btrim(telefoon)) BETWEEN 6 AND 20
  AND length(btrim(adres)) BETWEEN 3 AND 200
  AND length(email) <= 320 AND position('@' in email) > 1
  AND length(btrim(schooljaar)) BETWEEN 1 AND 20
  AND length(coalesce(opmerkingen, '')) <= 1000
  AND akkoord_privacy
  AND status = 'nieuw'
  AND betaald = false
  AND bedrag = 150
  AND betaald_op IS NULL
  AND betaalmethode IS NULL
  AND betaal_notitie IS NULL
  AND tenant_id IS NULL
);

-- Internal (organisation) bookings from the public page are still saved as approved, in the shape that form produces.
ALTER POLICY "Anyone can submit reservation" ON public.facility_reservations
WITH CHECK (
  length(btrim(name)) BETWEEN 1 AND 200
  AND length(btrim(phone)) BETWEEN 1 AND 50
  AND length(email) <= 320 AND position('@' in email) > 1
  AND reservation_type IN ('hall', 'kitchen', 'hall_and_kitchen')
  AND activity_type IN ('feest', 'familie', 'vergadering', 'overig')
  AND rooms BETWEEN 1 AND 5
  AND guest_count BETWEEN 0 AND 10000
  AND length(coalesce(notes, '')) <= 5000
  AND admin_notes IS NULL
  AND (
    status = 'pending'
    OR (status = 'approved' AND duration_hours BETWEEN 1 AND 4 AND coalesce(notes, '') LIKE '[INTERNE RESERVERING%')
  )
  AND duration_hours BETWEEN 1 AND 8
);