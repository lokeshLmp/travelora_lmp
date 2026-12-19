import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ScrollManager from '../components/ScrollManager';

export default function MainLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC]">
      <ScrollManager />
      <Navbar />
      <main id="main-content" className="flex-1 w-full">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}