import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
  useLocation,
} from "react-router-dom";

import Layout from "./components/Layout";
import Home from "./pages/Home";
import Vocabulary from "./pages/Vocabulary";
import Grammar from "./pages/Grammar";
import GrammarNoteRoute from "./pages/Grammar/NotePage";
import Programming from "./pages/Programming";
import ProgrammingNoteRoute from "./pages/Programming/NotePage";
import GeneralNotes from "./pages/GeneralNotes";

function SearchRedirect() {
  const location = useLocation();

  return (
    <Navigate
      to={{ pathname: "/", search: location.search }}
      replace
    />
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: "vocabulary/english", element: <Vocabulary /> },
      { path: "vocabulary/japanese", element: <Vocabulary /> },
      { path: "grammar", element: <Grammar /> },
      { path: "grammar/:noteId", element: <GrammarNoteRoute /> },
      { path: "programming", element: <Programming /> },
      { path: "programming/:noteId", element: <ProgrammingNoteRoute /> },
      { path: "notes", element: <GeneralNotes /> },
      { path: "search", element: <SearchRedirect /> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
