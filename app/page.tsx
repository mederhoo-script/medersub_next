import { redirect } from 'next/navigation';

// The product opens directly in the authenticated app experience.
export default function Home() {
  redirect('/dashboard');
}
