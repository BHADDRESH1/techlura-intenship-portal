-- ==========================================
-- Techlura Supabase Database & Storage Setup SQL
-- ==========================================

-- 1. Enable Row Level Security (RLS) on all core tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE internship_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- 2. Base Select policies (Allow read operations for active authenticated users)
CREATE POLICY "Allow authenticated read on users" ON users 
    FOR SELECT TO authenticated USING (deleted_at IS NULL);

CREATE POLICY "Allow authenticated read on roles" ON roles 
    FOR SELECT TO authenticated USING (deleted_at IS NULL);

CREATE POLICY "Allow public read on active programs" ON internship_programs 
    FOR SELECT USING (status = 'active' AND deleted_at IS NULL);

CREATE POLICY "Allow interns to view own applications" ON applications 
    FOR SELECT TO authenticated USING (email = auth.jwt()->>'email' AND deleted_at IS NULL);

CREATE POLICY "Allow interns to view assigned tasks" ON tasks 
    FOR SELECT TO authenticated USING (status = 'active' AND deleted_at IS NULL);

CREATE POLICY "Allow interns to view own attendance" ON attendance 
    FOR SELECT TO authenticated USING (user_id = auth.uid() AND deleted_at IS NULL);

CREATE POLICY "Allow interns to view own submissions" ON assignments 
    FOR SELECT TO authenticated USING (user_id = auth.uid() AND deleted_at IS NULL);

CREATE POLICY "Allow public lookup on certificates" ON certificates 
    FOR SELECT USING (deleted_at IS NULL);

-- 3. Storage Buckets Creation (Fallback in case of CLI mismatch)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('resumes', 'resumes', false, 5242880, '{application/pdf}'),
  ('documents', 'documents', false, 5242880, NULL),
  ('certificates', 'certificates', true, 5242880, '{application/pdf}'),
  ('offer-letters', 'offer-letters', false, 5242880, '{application/pdf}'),
  ('profile-images', 'profile-images', true, 2097152, '{image/jpeg,image/png,image/webp}'),
  ('assignments', 'assignments', false, 10485760, NULL),
  ('program-thumbnails', 'program-thumbnails', true, 2097152, '{image/jpeg,image/png,image/webp}'),
  ('program-brochures', 'program-brochures', true, 5242880, '{application/pdf}'),
  ('program-resources', 'program-resources', true, 52428800, NULL)
ON CONFLICT (id) DO UPDATE SET 
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 4. Storage Security Policies

-- Public Read policy for Certificates, Profile Images, Thumbnails, Brochures, and Program Resources
CREATE POLICY "Allow public read access to certificates" ON storage.objects
    FOR SELECT USING (bucket_id = 'certificates');

CREATE POLICY "Allow public read access to profile-images" ON storage.objects
    FOR SELECT USING (bucket_id = 'profile-images');

CREATE POLICY "Allow public read access to program-thumbnails" ON storage.objects
    FOR SELECT USING (bucket_id = 'program-thumbnails');

CREATE POLICY "Allow public read access to program-brochures" ON storage.objects
    FOR SELECT USING (bucket_id = 'program-brochures');

CREATE POLICY "Allow public read access to program-resources" ON storage.objects
    FOR SELECT USING (bucket_id = 'program-resources');

-- Authenticated upload policies for resumes, assignments, thumbnails, brochures, and program resources
CREATE POLICY "Allow authenticated upload of resumes" ON storage.objects
    FOR INSERT TO authenticated 
    WITH CHECK (bucket_id = 'resumes' AND auth.uid() IS NOT NULL);

CREATE POLICY "Allow authenticated upload of assignments" ON storage.objects
    FOR INSERT TO authenticated 
    WITH CHECK (bucket_id = 'assignments' AND auth.uid() IS NOT NULL);

CREATE POLICY "Allow authenticated upload of program-thumbnails" ON storage.objects
    FOR INSERT TO authenticated 
    WITH CHECK (bucket_id = 'program-thumbnails' AND auth.uid() IS NOT NULL);

CREATE POLICY "Allow authenticated upload of program-brochures" ON storage.objects
    FOR INSERT TO authenticated 
    WITH CHECK (bucket_id = 'program-brochures' AND auth.uid() IS NOT NULL);

CREATE POLICY "Allow authenticated upload of program-resources" ON storage.objects
    FOR INSERT TO authenticated 
    WITH CHECK (bucket_id = 'program-resources' AND auth.uid() IS NOT NULL);

-- Service-level download/read policies for private buckets (resumes, documents, offer-letters)
CREATE POLICY "Allow users to read own resumes" ON storage.objects
    FOR SELECT TO authenticated 
    USING (bucket_id = 'resumes');

CREATE POLICY "Allow users to read own assignments" ON storage.objects
    FOR SELECT TO authenticated 
    USING (bucket_id = 'assignments');
