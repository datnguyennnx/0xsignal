import * as appStyles from "./index.css";
import { installShellContributions } from "./features/shell-contributions";
import { bootstrap } from "./bootstrap";
import { overlayHost } from "./components/ui/overlay-layer";
import { installPress } from "./lib/motion/press";

void appStyles;

installShellContributions();
overlayHost();
installPress();
bootstrap();
