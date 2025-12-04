/* eslint global-require: off, no-console: off, promise/always-return: off */

/**
 * This module executes inside of electron's main process. You can start
 * electron renderer process from here and communicate with the other processes
 * through IPC.
 *
 * When running `npm run build` or `npm run build:main`, this file is compiled to
 * `./src/main.js` using webpack. This gives us some performance wins.
 */
import path from 'path';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { app, BrowserWindow, shell, ipcMain, screen } from 'electron';
import { autoUpdater } from 'electron-updater';
import log from 'electron-log';
import { exec } from 'child_process';
import { promisify } from 'util';
import MenuBuilder from './menu';
import { resolveHtmlPath } from './util';

const execAsync = promisify(exec);

// Helper to expand ~ to home directory
function expandPath(inputPath: string): string {
  if (inputPath.startsWith('~')) {
    return path.join(homedir(), inputPath.slice(1));
  }
  return inputPath;
}

class AppUpdater {
  constructor() {
    log.transports.file.level = 'info';
    autoUpdater.logger = log;
    autoUpdater.checkForUpdatesAndNotify();
  }
}

let mainWindow: BrowserWindow | null = null;

// Helper function to make the pet speak
export function makePetSpeak(text: string) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pet-speech', text);
  }
}

// Helper function to clear pet speech
export function clearPetSpeech() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pet-clear-speech');
  }
}

ipcMain.on('ipc-example', async (event, arg) => {
  const msgTemplate = (pingPong: string) => `IPC test: ${pingPong}`;
  console.log(msgTemplate(arg));
  event.reply('ipc-example', msgTemplate('pong'));
});

// Git commit reading functionality
interface GitCommit {
  hash: string;
  message: string;
  author: string;
  date: string;
}

async function getGitCommits(
  limit: number = 10,
  repoPath?: string,
): Promise<GitCommit[]> {
  try {
    let gitRoot: string;

    if (repoPath) {
      // Use provided repository path
      const expandedPath = expandPath(repoPath);
      const resolvedPath = path.resolve(expandedPath);
      if (!existsSync(resolvedPath)) {
        throw new Error(`Path does not exist: ${resolvedPath}`);
      }
      gitRoot = resolvedPath;
    } else {
      // Try to find git root starting from the project root (where package.json is)
      // This is more likely to be the user's own repo rather than the boilerplate
      let foundGitRoot: string | null = null;

      // First, try the project root (where the app was started from)
      // In development: process.cwd() should be the project root
      // In production: we'll need to walk up from the app path
      let projectRoot: string = app.isPackaged
        ? path.join(__dirname, '../../')
        : process.cwd();
      
      if (app.isPackaged) {
        // In production, try to find project root by looking for package.json
        // Start from the app directory and walk up
        let currentPath = path.join(__dirname, '../../');
        for (let i = 0; i < 5; i++) {
          const packageJsonPath = path.join(currentPath, 'package.json');
          if (existsSync(packageJsonPath)) {
            projectRoot = currentPath;
            break;
          }
          currentPath = path.dirname(currentPath);
        }
      }

      // Check the project root first (this is where YOUR repo should be)
      const projectGitPath = path.join(projectRoot, '.git');
      if (existsSync(projectGitPath)) {
        foundGitRoot = projectRoot;
      } else {
        // If not found, walk up from the app's directory (fallback)
        const appPath = app.isPackaged
          ? process.resourcesPath
          : path.join(__dirname, '../../');

        let currentPath = appPath;
        let foundGit = false;

        // Check up to 5 levels up for .git directory
        for (let i = 0; i < 5; i++) {
          try {
            const gitPath = path.join(currentPath, '.git');
            if (existsSync(gitPath)) {
              foundGitRoot = currentPath;
              foundGit = true;
              break;
            }
            currentPath = path.dirname(currentPath);
          } catch {
            break;
          }
        }

        if (!foundGit) {
          throw new Error('Not a git repository');
        }
      }

      if (!foundGitRoot) {
        throw new Error('Not a git repository');
      }

      gitRoot = foundGitRoot;
    }

    // Verify it's a git repository
    const gitPath = path.join(gitRoot, '.git');
    if (!existsSync(gitPath)) {
      throw new Error(`Not a git repository: ${gitRoot}`);
    }

    // Get recent commits with format: hash|author|date|message
    const { stdout } = await execAsync(
      `git log -n ${limit} --pretty=format:"%H|%an|%ad|%s" --date=short`,
      { cwd: gitRoot, maxBuffer: 1024 * 1024 },
    );

    if (!stdout.trim()) {
      return [];
    }

    const commits: GitCommit[] = stdout
      .trim()
      .split('\n')
      .map((line) => {
        const parts = line.split('|');
        if (parts.length >= 4) {
          return {
            hash: parts[0].substring(0, 7), // Short hash
            author: parts[1],
            date: parts[2],
            message: parts.slice(3).join('|'), // In case message contains |
          };
        }
        return null;
      })
      .filter((commit): commit is GitCommit => commit !== null);

    return commits;
  } catch (error) {
    console.error('Error reading git commits:', error);
    throw error;
  }
}

ipcMain.handle(
  'git-commits',
  async (_event, limit: number = 10, repoPath?: string) => {
    try {
      const commits = await getGitCommits(limit, repoPath);
      return { success: true, commits };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        commits: [],
      };
    }
  },
);

// Get git remote URL to help identify which repository is being used
ipcMain.handle('git-remote', async (_event, repoPath?: string) => {
  try {
    let gitRoot: string;

    if (repoPath) {
      const expandedPath = expandPath(repoPath);
      gitRoot = path.resolve(expandedPath);
    } else {
      // Use same logic as getGitCommits to find the repo
      let projectRoot: string = app.isPackaged
        ? path.join(__dirname, '../../')
        : process.cwd();

      if (app.isPackaged) {
        let currentPath = path.join(__dirname, '../../');
        for (let i = 0; i < 5; i++) {
          const packageJsonPath = path.join(currentPath, 'package.json');
          if (existsSync(packageJsonPath)) {
            projectRoot = currentPath;
            break;
          }
          currentPath = path.dirname(currentPath);
        }
      }

      const projectGitPath = path.join(projectRoot, '.git');
      if (existsSync(projectGitPath)) {
        gitRoot = projectRoot;
      } else {
        throw new Error('Not a git repository');
      }
    }

    const { stdout } = await execAsync('git remote get-url origin', {
      cwd: gitRoot,
      maxBuffer: 1024 * 1024,
    });

    return {
      success: true,
      remote: stdout.trim(),
      path: gitRoot,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      remote: null,
    };
  }
});

if (process.env.NODE_ENV === 'production') {
  const sourceMapSupport = require('source-map-support');
  sourceMapSupport.install();
}

const isDebug =
  process.env.NODE_ENV === 'development' || process.env.DEBUG_PROD === 'true';

if (isDebug) {
  require('electron-debug').default();
}

const installExtensions = async () => {
  const installer = require('electron-devtools-installer');
  const forceDownload = !!process.env.UPGRADE_EXTENSIONS;
  const extensions = ['REACT_DEVELOPER_TOOLS'];

  return installer
    .default(
      extensions.map((name) => installer[name]),
      forceDownload,
    )
    .catch(console.log);
};

const createWindow = async () => {
  if (isDebug) {
    await installExtensions();
  }

  const RESOURCES_PATH = app.isPackaged
    ? path.join(process.resourcesPath, 'assets')
    : path.join(__dirname, '../../assets');

  const getAssetPath = (...paths: string[]): string => {
    return path.join(RESOURCES_PATH, ...paths);
  };

  mainWindow = new BrowserWindow({
    show: false,
    width: 500,
    height: 350,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: true,
    icon: getAssetPath('icon.png'),
    webPreferences: {
      preload: app.isPackaged
        ? path.join(__dirname, 'preload.js')
        : path.join(__dirname, '../../.erb/dll/preload.js'),
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(resolveHtmlPath('index.html'));

  const positionPetInBottomLeft = () => {
    if (!mainWindow) return;
    
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;
    const windowBounds = mainWindow.getBounds();
    
    // Position in bottom-left corner with small margin
    const x = 20; // 20px from left edge
    const y = height - windowBounds.height - 20; // 20px from bottom edge
    
    mainWindow.setPosition(x, y);
  };

  mainWindow.on('ready-to-show', () => {
    if (!mainWindow) {
      throw new Error('"mainWindow" is not defined');
    }
    // Position pet in bottom-left corner
    positionPetInBottomLeft();
    mainWindow.show();
  });

  // Reposition when screen size changes or display is added/removed
  screen.on('display-added', positionPetInBottomLeft);
  screen.on('display-removed', positionPetInBottomLeft);
  screen.on('display-metrics-changed', positionPetInBottomLeft);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const menuBuilder = new MenuBuilder(mainWindow);
  menuBuilder.buildMenu();

  // Open urls in the user's browser
  mainWindow.webContents.setWindowOpenHandler((edata) => {
    shell.openExternal(edata.url);
    return { action: 'deny' };
  });

  // Remove this if your app does not use auto updates
  // eslint-disable-next-line
  new AppUpdater();
};

/**
 * Add event listeners...
 */

app.on('window-all-closed', () => {
  // Respect the OSX convention of having the application in memory even
  // after all windows have been closed
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app
  .whenReady()
  .then(() => {
    createWindow();
    app.on('activate', () => {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (mainWindow === null) createWindow();
    });
  })
  .catch(console.log);
