import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function About() {
  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
      <Navbar />
      
      <main className="flex-grow max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-24 py-12">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">
            About <span className="text-[#0B5ED7]">TECHLURA</span>
          </h1>
          <p className="mt-4 text-xl text-gray-500">
            Empowering the next generation of engineers and designers with hands-on internship programs that prepare them for industry challenges.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Our Mission</h2>
            <p className="text-gray-600 leading-relaxed mb-4">
              At TECHLURA, we believe that education is only the foundation. To truly excel, students need real-world experience, mentorship, and opportunities to build production-grade applications.
            </p>
            <p className="text-gray-600 leading-relaxed">
              We specialize in bridging the gap between academia and industry requirements. Our structured internships challenge candidates to research, write high-quality code, collaborate, and deploy live projects.
            </p>
          </div>
          
          <div className="bg-gradient-to-tr from-[#0B5ED7] to-[#1E88E5] text-white p-8 rounded-2xl shadow-md flex flex-col justify-center">
            <h2 className="text-2xl font-bold mb-4">Why Techlura Internships?</h2>
            <ul className="space-y-3.5">
              <li className="flex items-start">
                <svg className="h-6 w-6 text-blue-200 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>**Real-world Projects:** Work on features that get compiled, tested, and run in actual deployment scenarios.</span>
              </li>
              <li className="flex items-start">
                <svg className="h-6 w-6 text-blue-200 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>**Mentorship Support:** Interact with experienced mentors who review code and guide technical designs.</span>
              </li>
              <li className="flex items-start">
                <svg className="h-6 w-6 text-blue-200 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>**Certifications:** Receive an official Certificate of Internship Completion and an Recommendation/Offer Letter.</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-20 bg-white p-10 rounded-2xl shadow-sm border border-gray-100 text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Are you ready to grow?</h2>
          <p className="text-lg text-gray-500 max-w-2xl mx-auto mb-8">
            Explore our curated internship tracks in AI, Python Backend, Web Development, and UI/UX Design.
          </p>
          <Link
            href="/programs"
            className="inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-[#0B5ED7] hover:bg-[#1E88E5] transition-colors font-semibold"
          >
            Browse Programs
          </Link>
        </div>
      </main>
    </div>
  );
}
