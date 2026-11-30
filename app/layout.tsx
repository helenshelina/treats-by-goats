import type { Metadata } from "next";
import { Nunito_Sans } from 'next/font/google';
import { CartProvider } from '@/components/CartContext';
import Header from '@/components/Header';
import TelegramRefCapture from '@/components/TelegramRefCapture';
import "./globals.css";

const nunitoSans = Nunito_Sans({
  subsets: ['latin', 'cyrillic'],
  weight: ['300','400','600','700','900'],
  variable: '--font-nunito-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: "Гостинці від Кози",
  description: "продукти від щасливих кіз та корів",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk" className={`${nunitoSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[var(--bg)] text-[var(--ink)]">
        <CartProvider>
          <TelegramRefCapture />
          <Header />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
