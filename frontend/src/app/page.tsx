import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-white pt-32 pb-20 sm:pt-40 sm:pb-28 border-b border-gray-100">
        <div className="absolute inset-x-0 -top-40 -z-10 transform-gpu overflow-hidden blur-3xl sm:-top-80">
          <div
            className="relative left-[calc(50%-11rem)] aspect-1155/678 w-[36rem] -translate-x-1/2 rotate-[30deg] bg-gradient-to-tr from-[#0B5ED7] to-[#1E88E5] opacity-20 sm:left-[calc(50%-30rem)] sm:w-[72rem]"
            style={{
              clipPath:
                'polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)',
            }}
          />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-6xl max-w-4xl mx-auto leading-tight">
            Launch Your Engineering Career with <span className="text-[#0B5ED7]">TECHLURA</span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-gray-500 max-w-2xl mx-auto leading-relaxed">
            Gain real-world experience, build dynamic applications, and secure certified mentorship through our high-value internship programs.
          </p>
          
          <div className="mt-10 flex justify-center gap-4">
            <Link
              href="/programs"
              className="inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-semibold rounded-xl shadow-md text-white bg-[#0B5ED7] hover:bg-[#1E88E5] transition-colors"
            >
              Apply to Internships
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center justify-center px-6 py-3 border border-gray-200 text-base font-semibold rounded-xl bg-white hover:bg-gray-50 transition-colors text-gray-700"
            >
              Learn More
            </Link>
          </div>
        </div>
      </section>

      {/* Metrics Section */}
      <section className="bg-zinc-50 py-16 border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
            
            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm">
              <span className="text-4xl font-extrabold text-[#0B5ED7] block">4+ Tracks</span>
              <span className="text-sm font-semibold text-gray-500 uppercase tracking-wider mt-2 block">Seeded Specialties</span>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm">
              <span className="text-4xl font-extrabold text-green-600 block">5000+</span>
              <span className="text-sm font-semibold text-gray-500 uppercase tracking-wider mt-2 block">Interns Placed</span>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm">
              <span className="text-4xl font-extrabold text-[#1E88E5] block">98%</span>
              <span className="text-sm font-semibold text-gray-500 uppercase tracking-wider mt-2 block">Placement Success Rate</span>
            </div>

          </div>
        </div>
      </section>

      {/* Highlights Section */}
      <section className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
              Curated Professional Tracks
            </h2>
            <p className="mt-4 text-gray-500 text-lg">
              Explore specialized roadmaps led by industry engineering patterns.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            
            <div className="bg-zinc-50 border border-gray-100 p-6 rounded-2xl hover:shadow-md transition-shadow">
              <span className="h-10 w-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold mb-4">AI</span>
              <h3 className="text-lg font-bold text-gray-900 mb-2">AI & Machine Learning</h3>
              <p className="text-xs text-gray-500 leading-relaxed">Neural architectures, statistics, Pandas data cleansing, and deep learning model inference.</p>
            </div>

            <div className="bg-zinc-50 border border-gray-100 p-6 rounded-2xl hover:shadow-md transition-shadow">
              <span className="h-10 w-10 rounded-xl bg-green-100 text-green-700 flex items-center justify-center font-bold mb-4">FS</span>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Full-Stack Web Dev</h3>
              <p className="text-xs text-gray-500 leading-relaxed">Modern frontend layouts using Next.js/Vite and backend controllers connected to databases.</p>
            </div>

            <div className="bg-zinc-50 border border-gray-100 p-6 rounded-2xl hover:shadow-md transition-shadow">
              <span className="h-10 w-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold mb-4">PY</span>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Python Backend</h3>
              <p className="text-xs text-gray-500 leading-relaxed">FastAPI REST architectures, Postgres database operations, SQLAlchemy schema modeling, and caching.</p>
            </div>

            <div className="bg-zinc-50 border border-gray-100 p-6 rounded-2xl hover:shadow-md transition-shadow">
              <span className="h-10 w-10 rounded-xl bg-pink-100 text-pink-700 flex items-center justify-center font-bold mb-4">UX</span>
              <h3 className="text-lg font-bold text-gray-900 mb-2">UI/UX Product Design</h3>
              <p className="text-xs text-gray-500 leading-relaxed">High-fidelity wireframes, typography design systems, research user journeys, and interactive Figma prototyping.</p>
            </div>

          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-zinc-900 text-gray-400 py-12 mt-auto border-t border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center sm:text-left sm:flex sm:justify-between sm:items-center">
          <div>
            <span className="font-bold text-lg text-white">TECHLURA</span>
            <p className="text-xs text-gray-500 mt-2">© 2026 TECHLURA. All rights reserved.</p>
          </div>
          <div className="mt-4 sm:mt-0 flex justify-center gap-6 text-sm">
            <Link href="/programs" className="hover:text-white transition-colors">Programs</Link>
            <Link href="/about" className="hover:text-white transition-colors">About</Link>
            <Link href="/login" className="hover:text-white transition-colors">Admin Portal</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

