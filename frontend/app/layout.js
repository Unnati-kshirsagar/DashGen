import 'gridstack/dist/gridstack.min.css';
import './style.css';
export const metadata = {
  title: 'DashGen AI | Analytics Studio'
};
export default function Layout({
  children
}) {
  return <html lang="en"><body>{children}</body></html>;
}
