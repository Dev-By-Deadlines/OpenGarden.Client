import { useEffect } from "react";
import { connectToGameHub } from "../gameHub";

function App() {
  useEffect(() => {
    connectToGameHub().catch(console.error);
  }, []);

  return <></>;
}

export default App;
