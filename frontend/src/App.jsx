import React from 'react';

function App() {
  return (
    <div className="flex h-screen bg-[#1a1c23] text-white font-sans">
      
      {/* Sidebar */}
      <div className="w-64 border-r border-gray-800 p-6 flex flex-col">
        <h1 className="text-2xl font-bold text-[#00E599] mb-10 flex items-center gap-2">
          <span>〰️</span> PulseHook
        </h1>
        <nav className="flex flex-col gap-4 text-gray-400">
          <a href="#" className="bg-indigo-600 text-white px-4 py-2 rounded-lg flex items-center gap-3">
            Dashboard
          </a>
          <a href="#" className="px-4 py-2 hover:text-white transition-colors">Settings</a>
          <a href="#" className="px-4 py-2 hover:text-white transition-colors">API Docs</a>
        </nav>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-10 flex flex-col">
        <header className="flex justify-between items-center mb-8">
          <h2 className="text-xl font-semibold">Dashboard</h2>
        </header>
        
        <div className="flex-1 flex items-center justify-center border-2 border-dashed border-gray-700 rounded-xl">
          <p className="text-gray-500">Waiting for live webhook traffic...</p>
        </div>
      </div>
      
    </div>
  );
}

export default App;