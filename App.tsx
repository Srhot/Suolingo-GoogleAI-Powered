
import React, { useState, useEffect, useRef } from 'react';
import { generateAvatar, translateText, generateSpeech, transcribeAudio, getWordOfTheDay, getChatResponse, getGrammarChallenge, evaluateGrammarChallenge, analyzeGrammar, generateIllustration, generateFlashcardDeck, generateTest, generateSceneImage } from './services/geminiService';
import { decodeAudioData, AudioRecorder } from './services/audioUtils';
import { LanguageCode, AppStatus, Gender, CEFRLevel, ViewMode, WordOfTheDayData, Message, GrammarChallenge, GrammarChallengeResult, GrammarAnalysisResult, Flashcard, GeneratedTest } from './types';

const CEFR_LEVELS: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const AVATAR_NAMES = {
  female: 'Maya',
  male: 'Atlas'
};

const FLASHCARD_TOPICS = ['Business', 'Travel', 'Technology', 'Food', 'Social', 'Health', 'Education', 'Environment'];

const App: React.FC = () => {
  // --- State ---
  const [sourceLang, setSourceLang] = useState<LanguageCode>('tr');
  const [targetLang, setTargetLang] = useState<LanguageCode>('en');
  const [sourceText, setSourceText] = useState('');
  const [targetText, setTargetText] = useState('');
  
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [currentView, setCurrentView] = useState<ViewMode>('home');
  
  // Avatar State
  const [currentGender, setCurrentGender] = useState<Gender>('female');
  const [avatars, setAvatars] = useState<Record<Gender, string | null>>({
    female: null,
    male: null
  });

  // CEFR State
  const [cefrLevel, setCefrLevel] = useState<CEFRLevel>('B1');
  
  // Word of the Day
  const [wotd, setWotd] = useState<WordOfTheDayData | null>(null);
  const [wotdImage, setWotdImage] = useState<string | null>(null);

  // Conversation Mode State
  const [chatMessages, setChatMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');

  // Grammar Correction State
  const [grammarMode, setGrammarMode] = useState<'challenge' | 'check'>('challenge');
  const [challengeData, setChallengeData] = useState<GrammarChallenge | null>(null);
  const [challengeInput, setChallengeInput] = useState('');
  const [challengeResult, setChallengeResult] = useState<GrammarChallengeResult | null>(null);
  const [checkInput, setCheckInput] = useState('');
  const [checkResult, setCheckResult] = useState<GrammarAnalysisResult | null>(null);

  // Flashcard State
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  
  // Test/Quiz State
  const [testData, setTestData] = useState<GeneratedTest | null>(null);
  const [userAnswers, setUserAnswers] = useState<Record<number, string>>({}); // for quizzes
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [testInput, setTestInput] = useState(''); // for writing/speaking input
  const [testFeedback, setTestFeedback] = useState<GrammarAnalysisResult | null>(null);
  
  // Role Play State
  const [sceneImage, setSceneImage] = useState<string | null>(null);
  const [currentScenario, setCurrentScenario] = useState<string | null>(null);

  // Menu State
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRolePlayOpen, setIsRolePlayOpen] = useState(false);
  
  // Test Yourself Menu State
  const [isTestMenuOpen, setIsTestMenuOpen] = useState(false);
  const [isGrammarQuizMenuOpen, setIsGrammarQuizMenuOpen] = useState(false);
  const [isIeltsMenuOpen, setIsIeltsMenuOpen] = useState(false);
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Recording Timer
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  
  // --- Refs ---
  const recorderRef = useRef<AudioRecorder>(new AudioRecorder());
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<AppStatus>(AppStatus.IDLE);

  // Sync status ref
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // --- Initialization ---
  useEffect(() => {
    const init = async () => {
      // Initialize AudioContext
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      audioContextRef.current = new AudioCtx({ sampleRate: 24000 });

      // Check LocalStorage for settings
      const cachedLevel = localStorage.getItem('suolingo_cefr_level');
      if (cachedLevel && CEFR_LEVELS.includes(cachedLevel as CEFRLevel)) {
        setCefrLevel(cachedLevel as CEFRLevel);
      }

      // Check LocalStorage for Avatars - UPDATED KEY TO V4 (New Aesthetic)
      const cachedFemale = localStorage.getItem('suolingo_avatar_female_v4');
      const cachedMale = localStorage.getItem('suolingo_avatar_male_v4');

      // Helper to clean hash from fallback url
      const cleanUrl = (url: string) => url.replace('#fallback', '');

      if (cachedFemale && cachedMale) {
        setAvatars({ female: cleanUrl(cachedFemale), male: cleanUrl(cachedMale) });
      } else {
        // No cache detected, generate fresh ones via API
        try {
           const [femaleUrl, maleUrl] = await Promise.all([
             generateAvatar('female'),
             generateAvatar('male')
           ]);
           
           setAvatars({ female: cleanUrl(femaleUrl), male: cleanUrl(maleUrl) });
           
           try {
             if (!femaleUrl.includes('#fallback')) {
                localStorage.setItem('suolingo_avatar_female_v4', femaleUrl);
             }
             if (!maleUrl.includes('#fallback')) {
                localStorage.setItem('suolingo_avatar_male_v4', maleUrl);
             }
           } catch (e) {
             console.warn("Could not cache avatars to LocalStorage.");
           }
        } catch (e) {
           console.error("Avatar generation error", e);
        }
      }
    };
    init();

    return () => {
      audioContextRef.current?.close();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  // Fetch Word of the Day when level changes or on initial load
  const fetchWotd = async (force: boolean = false) => {
    if (wotd && !force && wotdImage) return;

    setStatus(AppStatus.LOADING_WOTD);
    setWotd(null);
    setWotdImage(null);
    try {
      const data = await getWordOfTheDay(cefrLevel);
      setWotd(data);
      // Async generate image from meaning
      generateIllustration(data.englishDefinition).then(url => {
        if (url) setWotdImage(url);
      });
    } catch (e) {
      console.error("Failed to fetch WOTD", e);
      showError("Could not fetch Word of the Day");
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };

  useEffect(() => {
    fetchWotd();
  }, [cefrLevel]);

  // Handle Test Generation on View Change
  useEffect(() => {
    // Check if the current view is a "Test" mode (Quiz or IELTS)
    if (currentView.startsWith('quiz_') || currentView.startsWith('ielts_')) {
      handleLoadTest();
    }
  }, [currentView, cefrLevel]);

  const handleLoadTest = async () => {
    setStatus(AppStatus.GENERATING_TEST);
    setTestData(null);
    setUserAnswers({});
    setTestSubmitted(false);
    setTestInput('');
    setTestFeedback(null);

    try {
      const test = await generateTest(currentView, cefrLevel);
      setTestData(test);
    } catch (e) {
      console.error(e);
      showError("Failed to generate test.");
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };
  
  // Handle Role Play Initialization
  useEffect(() => {
     if (currentView.startsWith('roleplay_')) {
        const scenario = currentView.split('_')[1]; // restaurant, hotel etc.
        if (scenario !== currentScenario) {
            handleInitRolePlay(scenario);
        }
     }
  }, [currentView]);
  
  const handleInitRolePlay = async (scenario: string) => {
     setCurrentScenario(scenario);
     setSceneImage(null);
     setChatMessages([]);
     setStatus(AppStatus.GENERATING_SCENE);
     
     try {
        // Generate Scene Image
        const image = await generateSceneImage(scenario);
        if (image) setSceneImage(image);
        
        // Start the chat with a welcome message from the "role"
        // We simulate this by sending a "system" start to Gemini (hidden from UI) or just prompting it
        const introPrompt = `(System: The user has entered the ${scenario}. You are the main character in this setting (e.g. Waiter/Receptionist). Start the conversation naturally.)`;
        const startMsg = await getChatResponse([], introPrompt, cefrLevel, currentGender, scenario);
        
        const aiMsg: Message = { role: 'model', text: startMsg };
        setChatMessages([aiMsg]);
        handleSpeakText(startMsg, 'en');

     } catch (e) {
        showError("Failed to initialize role play scene");
     } finally {
        setStatus(AppStatus.IDLE);
     }
  };

  // Handle Grammar Challenge Loading
  useEffect(() => {
    if (currentView === 'grammar_correction' && grammarMode === 'challenge' && !challengeData) {
      loadNewChallenge();
    }
  }, [currentView, grammarMode]);

  const loadNewChallenge = async () => {
    setStatus(AppStatus.TRANSLATING);
    setChallengeResult(null);
    setChallengeInput('');
    try {
      const data = await getGrammarChallenge(cefrLevel);
      setChallengeData(data);
    } catch (e) {
      showError("Failed to load grammar challenge");
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };

  // Sync Translation Text Clearing
  useEffect(() => {
    if (sourceText.trim() === '') {
      setTargetText('');
    }
  }, [sourceText]);

  // Scroll to bottom of chat
  useEffect(() => {
    if (currentView === 'conversation' || currentView.startsWith('roleplay_')) {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, currentView]);

  // --- Keyboard Shortcuts ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (currentView === 'translation') {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          handleTranslate();
        }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'S') {
          e.preventDefault();
          handleSwap();
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sourceText, sourceLang, targetLang, cefrLevel, currentView]);

  // --- Handlers ---
  const showError = (message: string) => {
    setErrorMsg(message);
    setTimeout(() => setErrorMsg(null), 4000);
  };

  const handleLevelChange = (level: CEFRLevel) => {
    setCefrLevel(level);
    localStorage.setItem('suolingo_cefr_level', level);
    showError(`Level updated to ${level}`);
    
    // Reset views if level changes
    if (currentView === 'conversation') {
        setChatMessages([]);
    }
    if (currentView === 'grammar_correction') {
        setChallengeData(null); // Will trigger reload
    }
    if (currentView === 'flashcard') {
        setFlashcards([]);
        setSelectedTopic(null);
    }
  };

  const handleSwap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setSourceText(targetText);
    setTargetText(sourceText);
  };

  const handleToggleGender = () => {
    setCurrentGender(prev => prev === 'female' ? 'male' : 'female');
  };

  const handleTranslate = async () => {
    if (!sourceText.trim()) return;
    setStatus(AppStatus.TRANSLATING);
    try {
      const translation = await translateText(sourceText, sourceLang, targetLang, cefrLevel);
      setTargetText(translation);
    } catch (e: any) {
      console.error(e);
      if (e.message?.includes('429')) {
        showError('API limit reached. Please try again later.');
      } else {
        showError('Translation failed. Please check your connection.');
      }
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };

  const handleSpeakText = async (text: string, lang: LanguageCode) => {
    if (!text) return;
    
    // Resume context immediately on user click to satisfy browser policy
    if (audioContextRef.current?.state === 'suspended') {
        try { await audioContextRef.current.resume(); } catch(e) { console.error(e); }
    }

    if (status === AppStatus.SPEAKING) return;
    
    setStatus(AppStatus.SPEAKING);
    try {
      const base64Audio = await generateSpeech(text, lang, currentGender, cefrLevel);
      
      if (base64Audio && audioContextRef.current) {
        const audioBuffer = await decodeAudioData(base64Audio, audioContextRef.current);
        const source = audioContextRef.current.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContextRef.current.destination);
        
        source.onended = () => setStatus(AppStatus.IDLE);
        source.start();
      } else {
        setStatus(AppStatus.IDLE);
      }
    } catch (e) {
      console.error(e);
      showError('Could not generate speech.');
      setStatus(AppStatus.IDLE);
    }
  };

  const startTimer = () => {
    setRecordingSeconds(0);
    timerIntervalRef.current = window.setInterval(() => {
      setRecordingSeconds(prev => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setRecordingSeconds(0);
  };

  // --- Flashcard Handlers ---
  const handleLoadDeck = async (topic: string) => {
    setSelectedTopic(topic);
    setStatus(AppStatus.LOADING_FLASHCARDS);
    try {
      const cards = await generateFlashcardDeck(topic, cefrLevel);
      setFlashcards(cards);
      setCurrentCardIndex(0);
      setIsFlipped(false);
    } catch (e) {
      showError("Could not load flashcards");
      setSelectedTopic(null);
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };

  const handleNextCard = (keepInDeck: boolean) => {
    setIsFlipped(false);
    setTimeout(() => {
      if (!keepInDeck) {
        // Simple logic for now: just move next, in future could filter out "mastered"
      }
      setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
    }, 300);
  };

  // --- Grammar Handlers ---
  const handleCheckChallenge = async () => {
    if (!challengeData || !challengeInput.trim()) return;
    setStatus(AppStatus.TRANSLATING);
    try {
      const result = await evaluateGrammarChallenge(challengeData.incorrectSentence, challengeInput);
      setChallengeResult(result);
    } catch (e) {
      showError("Could not check grammar");
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };

  const handleCheckGrammar = async () => {
    if (!checkInput.trim()) return;
    setStatus(AppStatus.TRANSLATING);
    try {
      const result = await analyzeGrammar(checkInput, cefrLevel);
      setCheckResult(result);
    } catch (e) {
      showError("Could not analyze text");
    } finally {
      setStatus(AppStatus.IDLE);
    }
  };

  // --- Test/Quiz Handlers ---
  const handleSubmitTest = async () => {
    if (!testData) return;

    if (testData.type === 'writing' || testData.type === 'speaking') {
       // Evaluate writing/speaking
       setStatus(AppStatus.TRANSLATING);
       try {
         const result = await analyzeGrammar(testInput, cefrLevel);
         setTestFeedback(result);
         setTestSubmitted(true);
       } catch (e) {
         showError("Could not evaluate response.");
       } finally {
         setStatus(AppStatus.IDLE);
       }
    } else {
       // Quiz/Reading/Listening - just show results locally
       setTestSubmitted(true);
    }
  };

  // --- Conversation Mode Logic ---
  const handleSendChat = async (text: string) => {
      if (!text.trim()) return;
      
      const userMsg: Message = { role: 'user', text: text };
      const updatedMessages = [...chatMessages, userMsg];
      
      setChatMessages(updatedMessages);
      
      setStatus(AppStatus.TRANSLATING); 
      
      try {
          const aiResponseText = await getChatResponse(
              updatedMessages, 
              text, 
              cefrLevel, 
              currentGender, 
              currentScenario || undefined // Pass scenario if in Role-Play
          );
          
          const aiMsg: Message = { role: 'model', text: aiResponseText };
          setChatMessages([...updatedMessages, aiMsg]);
          
          await handleSpeakText(aiResponseText, 'en'); 
          
      } catch (e) {
          console.error(e);
          showError("Failed to get response");
      } finally {
          setStatus(AppStatus.IDLE);
      }
  };

  // --- Microphone Logic with Silence Detection ---
  const handleMicToggle = async () => {
    if (status === AppStatus.RECORDING) {
       await stopRecordingAndProcess();
    } else {
      try {
        setStatus(AppStatus.RECORDING);
        startTimer();
        const onSilenceDetected = async () => {
           console.log("Silence detected! Processing...");
           await stopRecordingAndProcess();
        };
        await recorderRef.current.startWithSilenceDetection(onSilenceDetected);
      } catch (e) {
        console.error("Mic error", e);
        showError('Microphone access error. Check permissions.');
        stopTimer();
        setStatus(AppStatus.IDLE);
      }
    }
  };

  const stopRecordingAndProcess = async () => {
      if (statusRef.current !== AppStatus.RECORDING) return;

      statusRef.current = AppStatus.TRANSLATING;
      setStatus(AppStatus.TRANSLATING); 
      stopTimer();
      
      try {
        const { base64Audio, mimeType } = await recorderRef.current.stop();
        
        if (!base64Audio) {
            console.warn("No audio recorded");
            setStatus(AppStatus.IDLE);
            return;
        }

        const { text: transcription, detectedLanguage } = await transcribeAudio(base64Audio, mimeType);
        
        if (transcription) {
            if (currentView === 'translation') {
                if (detectedLanguage !== sourceLang) {
                    setSourceLang(detectedLanguage);
                    setTargetLang(sourceLang); 
                    setSourceText(transcription);
                    const translation = await translateText(transcription, detectedLanguage, sourceLang, cefrLevel);
                    setTargetText(translation);
                    showError(`Detected ${detectedLanguage === 'tr' ? 'Turkish' : 'English'} - Swapped!`);
                } else {
                    setSourceText(transcription);
                    const translation = await translateText(transcription, sourceLang, targetLang, cefrLevel);
                    setTargetText(translation);
                }
            } else if (currentView === 'conversation') {
                await handleSendChat(transcription);
            } else if (currentView === 'grammar_correction') {
               if (grammarMode === 'challenge') {
                 setChallengeInput(transcription);
               } else {
                 setCheckInput(transcription);
               }
            } else if (testData && (testData.type === 'writing' || testData.type === 'speaking')) {
               // Populate input for Test Mode (Writing/Speaking)
               setTestInput(prev => prev + ' ' + transcription);
            } else if (currentView.startsWith('roleplay_')) {
               // Handle Role Play Chat
               await handleSendChat(transcription);
            }
        }
      } catch (e) {
        console.error(e);
        showError('Could not process audio. Try speaking clearer.');
      } finally {
        setStatus(AppStatus.IDLE);
      }
  };


  // --- UI Helpers ---
  const getLanguageLabel = (code: LanguageCode) => code === 'tr' ? '🇹🇷 Türkçe' : '🇬🇧 English';
  const getPlaceholder = (code: LanguageCode) => code === 'tr' ? 'Buraya yazın...' : 'Type here...';
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const currentAvatarUrl = avatars[currentGender];
  const currentAvatarName = AVATAR_NAMES[currentGender];

  const handleMenuClick = (mode: ViewMode) => {
    setCurrentView(mode);
    setIsMenuOpen(false);
    
    // Refresh WOTD if entering that view and it's missing (though it loads on init)
    if (mode === 'word_of_day' && !wotd) {
        fetchWotd();
    }
    
    // Initial setup for Conversation
    if (mode === 'conversation' && chatMessages.length === 0) {
        // Chat is clear initially
    }
  };

  // --- Sub-Components ---
  
  const renderAvatar = (size: 'large' | 'medium' | 'small' = 'large', showStatus = true) => (
    <div className="relative group mx-auto w-max">
      {/* Avatar Container */}
      <div className={`
        ${size === 'large' ? 'w-48 h-48 sm:w-64 sm:h-64' : ''} 
        ${size === 'medium' ? 'w-24 h-24 sm:w-32 sm:h-32' : ''}
        ${size === 'small' ? 'w-12 h-12' : ''}
        rounded-full overflow-hidden shadow-2xl border-purple-300 bg-white mx-auto transition-all duration-300
        ${size !== 'small' ? 'border-4' : 'border-2'}
      `}>
        {currentAvatarUrl ? (
          <img 
            src={currentAvatarUrl} 
            alt={`${currentGender} AI Language Teacher Avatar`}
            className="w-full h-full object-cover animate-subtle-pulse transform transition-transform duration-700 hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-purple-300 bg-purple-50">
             <div className="animate-spin" />
          </div>
        )}
      </div>
      
      {/* Avatar Swap Button (Only Large/Medium) */}
      {size !== 'small' && (
      <button
        onClick={handleToggleGender}
        className="absolute bottom-0 right-0 sm:bottom-0 sm:right-0 p-2 sm:p-2.5 bg-white/90 hover:bg-white text-purple-600 rounded-full shadow-md border border-purple-200 transition-all transform hover:scale-110 active:scale-95 z-20 translate-x-2 translate-y-2"
        title="Switch Character"
      >
        <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
      </button>
      )}

      {/* Status Bubble */}
      {showStatus && size !== 'small' && (status !== AppStatus.IDLE || recordingSeconds > 0) && (
          <div className="absolute -bottom-4 left-1/2 transform -translate-x-1/2 bg-white px-4 py-2 rounded-full shadow-lg border border-purple-100 whitespace-nowrap z-10 min-w-[140px] text-center">
            <span className="text-sm font-medium text-purple-600 flex items-center justify-center gap-2">
              {status === AppStatus.TRANSLATING && "Thinking..."}
              {status === AppStatus.SPEAKING && "Speaking..."}
              {status === AppStatus.LOADING_FLASHCARDS && "Creating Deck..."}
              {status === AppStatus.GENERATING_TEST && "Generating Test..."}
              {status === AppStatus.GENERATING_SCENE && "Setting Scene..."}
              {status === AppStatus.RECORDING && (
                <span className="flex items-center gap-2 text-red-500">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
                  Listening {formatTime(recordingSeconds)}
                </span>
              )}
            </span>
          </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-gray-50 font-sans">
      
      {/* --- TOP BAR --- */}
      <div className="fixed top-0 left-0 right-0 h-16 bg-white shadow-sm z-40 flex items-center justify-between px-4">
        {/* Left: Hamburger Menu */}
        <div className="flex items-center">
          <button 
            onClick={() => setIsMenuOpen(true)}
            className="p-2 hover:bg-gray-100 rounded-lg text-gray-700 focus:outline-none"
            aria-label="Open Menu"
          >
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>

        {/* Center: CEFR Level Selector */}
        <div className="flex items-center space-x-2 bg-purple-50 px-3 py-1.5 rounded-full border border-purple-100">
          <div className="p-1 bg-purple-200 rounded-full">
            <svg className="w-4 h-4 text-purple-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <span className="text-xs font-bold text-purple-800 uppercase tracking-wide hidden sm:block">Level:</span>
          <select 
            value={cefrLevel} 
            onChange={(e) => handleLevelChange(e.target.value as CEFRLevel)}
            className="bg-transparent text-purple-900 font-bold focus:outline-none cursor-pointer text-sm"
          >
            {CEFR_LEVELS.map(level => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
        </div>

        {/* Right: Live Chat Icon */}
        <div className="flex items-center">
          <button 
            onClick={() => handleMenuClick('conversation')}
            className="p-2 bg-gradient-to-tr from-purple-600 to-blue-600 text-white rounded-full shadow-md hover:shadow-lg transform transition-transform hover:scale-105 active:scale-95"
            title="Start Live Conversation"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </button>
        </div>
      </div>

      {/* --- SIDE MENU (Drawer) --- */}
      {isMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-50 transition-opacity"
          onClick={() => setIsMenuOpen(false)}
        />
      )}
      
      <div className={`fixed top-0 left-0 h-full w-80 bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-in-out ${isMenuOpen ? 'translate-x-0' : '-translate-x-full'} overflow-y-auto`}>
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gradient-to-br from-purple-600 to-purple-800 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <span className="text-2xl">⚡</span> Suolingo AI
          </h2>
          <button onClick={() => setIsMenuOpen(false)} className="text-white/80 hover:text-white">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <nav className="p-4 space-y-1">
          <MenuLink 
            label="Home" 
            active={currentView === 'home'} 
            onClick={() => handleMenuClick('home')} 
            icon={<path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />}
          />
          <MenuLink 
            label="Translation Mode" 
            subLabel="Bidirectional TR ↔ EN"
            active={currentView === 'translation'} 
            onClick={() => handleMenuClick('translation')} 
            icon={<path d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />}
          />
          <MenuLink 
            label="Live Conversation" 
            subLabel="Voice-only chat practice"
            active={currentView === 'conversation'} 
            onClick={() => handleMenuClick('conversation')} 
            icon={<path d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />}
          />
           <MenuLink 
            label="Grammar Correction" 
            subLabel="Real-time feedback"
            active={currentView === 'grammar_correction'} 
            onClick={() => handleMenuClick('grammar_correction')} 
            icon={<path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />}
          />
           <MenuLink 
            label="Word of the Day" 
            subLabel="Vocabulary with examples"
            active={currentView === 'word_of_day'} 
            onClick={() => handleMenuClick('word_of_day')} 
            icon={<path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />}
          />
           <MenuLink 
            label="Flashcard Mode" 
            subLabel="Interactive learning"
            active={currentView === 'flashcard'} 
            onClick={() => handleMenuClick('flashcard')} 
            icon={<path d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />}
          />
           
          {/* Test Yourself Nested Accordion */}
           <div className="pt-2">
            <button 
              onClick={() => setIsTestMenuOpen(!isTestMenuOpen)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-colors ${
                isTestMenuOpen ? 'bg-purple-50 text-purple-700' : 'hover:bg-gray-50 text-gray-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${isTestMenuOpen ? 'bg-purple-100' : 'bg-gray-100'}`}>
                   <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                   </svg>
                </div>
                <div className="text-left">
                  <div className="font-semibold">Test Yourself</div>
                  <div className="text-xs opacity-70">Assess your skills</div>
                </div>
              </div>
              <svg className={`w-4 h-4 transition-transform duration-200 ${isTestMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            <div className={`space-y-1 pl-4 mt-1 transition-all overflow-hidden ${isTestMenuOpen ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}>
              
              {/* Grammar Quiz Submenu */}
               <div className="relative">
                 <button 
                    onClick={() => setIsGrammarQuizMenuOpen(!isGrammarQuizMenuOpen)}
                    className={`w-full text-left px-4 py-2.5 text-sm rounded-lg transition-colors flex items-center justify-between gap-2 ${isGrammarQuizMenuOpen ? 'text-purple-700 bg-purple-50' : 'text-gray-600 hover:text-purple-700 hover:bg-purple-50'}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-300"></span>
                      Grammar Quiz
                    </div>
                     <svg className={`w-3 h-3 transition-transform duration-200 ${isGrammarQuizMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                     </svg>
                 </button>
                 <div className={`space-y-1 pl-2 transition-all overflow-hidden ${isGrammarQuizMenuOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <SubMenuLink label="Past Tenses" onClick={() => handleMenuClick('quiz_past_tenses')} />
                    <SubMenuLink label="Present Tenses" onClick={() => handleMenuClick('quiz_present_tenses')} />
                    <SubMenuLink label="Future Tenses" onClick={() => handleMenuClick('quiz_future_tenses')} />
                    <SubMenuLink label="Prepositions" onClick={() => handleMenuClick('quiz_prepositions')} />
                 </div>
               </div>

               {/* IELTS-TOEFL Prep Submenu */}
               <div className="relative">
                 <button 
                    onClick={() => setIsIeltsMenuOpen(!isIeltsMenuOpen)}
                    className={`w-full text-left px-4 py-2.5 text-sm rounded-lg transition-colors flex items-center justify-between gap-2 ${isIeltsMenuOpen ? 'text-purple-700 bg-purple-50' : 'text-gray-600 hover:text-purple-700 hover:bg-purple-50'}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-300"></span>
                      IELTS-TOEFL Prep
                    </div>
                     <svg className={`w-3 h-3 transition-transform duration-200 ${isIeltsMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                     </svg>
                 </button>
                 <div className={`space-y-1 pl-2 transition-all overflow-hidden ${isIeltsMenuOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <SubMenuLink label="Reading" onClick={() => handleMenuClick('ielts_reading')} />
                    <SubMenuLink label="Listening" onClick={() => handleMenuClick('ielts_listening')} />
                    <SubMenuLink label="Speaking" onClick={() => handleMenuClick('ielts_speaking')} />
                    <SubMenuLink label="Writing" onClick={() => handleMenuClick('ielts_writing')} />
                 </div>
               </div>

            </div>
          </div>

          <div className="pt-2">
            <button 
              onClick={() => setIsRolePlayOpen(!isRolePlayOpen)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-colors ${
                isRolePlayOpen ? 'bg-purple-50 text-purple-700' : 'hover:bg-gray-50 text-gray-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${isRolePlayOpen ? 'bg-purple-100' : 'bg-gray-100'}`}>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <div className="text-left">
                  <div className="font-semibold">Role-Play</div>
                  <div className="text-xs opacity-70">Real-world scenarios</div>
                </div>
              </div>
              <svg className={`w-4 h-4 transition-transform duration-200 ${isRolePlayOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            <div className={`space-y-1 pl-4 mt-1 transition-all overflow-hidden ${isRolePlayOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
              <RolePlayLink label="Restaurant" onClick={() => handleMenuClick('roleplay_restaurant')} />
              <RolePlayLink label="Job Interview" onClick={() => handleMenuClick('roleplay_interview')} />
              <RolePlayLink label="Shopping" onClick={() => handleMenuClick('roleplay_shopping')} />
              <RolePlayLink label="Doctor" onClick={() => handleMenuClick('roleplay_doctor')} />
              <RolePlayLink label="Hotel" onClick={() => handleMenuClick('roleplay_hotel')} />
              <RolePlayLink label="Airport" onClick={() => handleMenuClick('roleplay_airport')} />
            </div>
          </div>
        </nav>
      </div>

      {/* --- Toast & Status --- */}
      {errorMsg && (
        <div className="fixed top-20 right-4 z-50 animate-slide-in">
          <div className="bg-red-500 text-white px-6 py-3 rounded-lg shadow-xl flex items-center gap-3">
             <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <span className="font-medium text-sm">{errorMsg}</span>
          </div>
        </div>
      )}

      {/* --- MAIN CONTENT AREA --- */}
      <div className="flex-grow pt-20 px-4 pb-24">
        
        {/* === HOME DASHBOARD === */}
        {currentView === 'home' && (
          <div className="max-w-2xl mx-auto space-y-8">
            
            {/* 1. Avatar Section */}
            <div className="text-center">
              {renderAvatar('large', false)}
              <h1 className="mt-4 text-3xl font-bold text-gray-800 tracking-tight">
                {currentAvatarName}
              </h1>
              <p className="text-purple-600 font-medium">Your AI English Teacher</p>
            </div>

            {/* 2. Stats Row */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-orange-100 flex items-center justify-between">
                <div>
                  <div className="text-xs text-gray-500 font-bold uppercase">Daily Streak</div>
                  <div className="text-2xl font-black text-orange-500">5 Days 🔥</div>
                </div>
              </div>
               <div className="bg-white p-4 rounded-2xl shadow-sm border border-blue-100 flex items-center justify-between">
                <div>
                  <div className="text-xs text-gray-500 font-bold uppercase">Daily Goal</div>
                  <div className="text-2xl font-black text-blue-500">3/5</div>
                </div>
                <div className="h-10 w-10 rounded-full border-4 border-blue-100 flex items-center justify-center text-xs font-bold text-blue-500">
                  60%
                </div>
              </div>
            </div>

            {/* 3. Word of the Day Card - REDESIGNED */}
            <div className="bg-white rounded-3xl shadow-lg border border-purple-100 overflow-hidden group">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-3 flex justify-between items-center text-white">
                <h3 className="font-bold flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
                  Daily Discovery
                </h3>
                <span className="text-xs bg-white/20 backdrop-blur-sm px-2 py-1 rounded font-mono border border-white/30">{cefrLevel}</span>
              </div>
              
              <div className="p-6">
                {wotd ? (
                  <div className="flex flex-col sm:flex-row gap-6">
                    {/* Illustration Side (Right on desktop, Top on mobile) */}
                     <div className="sm:order-2 flex-shrink-0 mx-auto sm:mx-0">
                       {wotdImage ? (
                         <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl overflow-hidden shadow-md border-4 border-purple-50">
                           <img src={wotdImage} alt={wotd.word} className="w-full h-full object-cover transform hover:scale-110 transition-transform duration-500" />
                         </div>
                       ) : (
                         <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl bg-gray-100 animate-pulse flex items-center justify-center text-gray-300">
                           <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" /></svg>
                         </div>
                       )}
                     </div>

                    {/* Content Side */}
                    <div className="flex-1 space-y-4 sm:order-1">
                       <div className="flex justify-between items-start">
                         <div>
                            <div className="flex items-center gap-3">
                              <h2 className="text-3xl font-black text-gray-800 tracking-tight">{wotd.word}</h2>
                              <button 
                                onClick={(e) => { e.stopPropagation(); handleSpeakText(wotd.word, 'en'); }}
                                className="p-2 bg-purple-100 hover:bg-purple-200 text-purple-600 rounded-full transition-colors"
                                title="Pronounce"
                              >
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z" /></svg>
                              </button>
                            </div>
                            <div className="text-gray-500 font-mono text-sm mt-1 flex items-center gap-2">
                               <span>{wotd.pronunciation}</span>
                               <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                               <span className="uppercase text-xs font-bold bg-gray-100 px-1.5 py-0.5 rounded text-gray-500">{wotd.type}</span>
                            </div>
                         </div>
                       </div>
                       
                       <div className="space-y-2">
                          <p className="text-gray-800 font-medium text-base sm:text-lg leading-relaxed">{wotd.englishDefinition}</p>
                          <p className="text-gray-500 italic text-sm">{wotd.turkishDefinition}</p>
                       </div>
                       
                       <div className="space-y-3 mt-4">
                          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Examples</h4>
                          {wotd.exampleSentences.map((sentence, idx) => (
                             <div key={idx} className="bg-purple-50 p-3 rounded-xl border-l-4 border-purple-300">
                                <p className="text-purple-900 font-medium text-sm">"{sentence}"</p>
                                <p className="text-purple-500 text-xs mt-1">{wotd.exampleTranslations[idx]}</p>
                             </div>
                          ))}
                       </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-48 flex items-center justify-center text-gray-400 animate-pulse flex-col gap-2">
                    <svg className="w-8 h-8 animate-spin text-purple-200" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    <span>Curating your word for Level {cefrLevel}...</span>
                  </div>
                )}
              </div>
            </div>

            {/* 4. Quick Actions */}
            <div className="grid grid-cols-2 gap-4">
              <button 
                onClick={() => handleMenuClick('translation')}
                className="p-4 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl text-white shadow-lg shadow-purple-200 transform transition-transform active:scale-95 flex flex-col items-center justify-center gap-2"
              >
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" /></svg>
                <span className="font-bold">Start Translating</span>
              </button>
              <button 
                onClick={() => handleMenuClick('conversation')}
                className="p-4 bg-white border border-gray-200 rounded-2xl text-purple-700 shadow-sm hover:bg-gray-50 transform transition-transform active:scale-95 flex flex-col items-center justify-center gap-2"
              >
                <svg className="w-8 h-8 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                <span className="font-bold">Practice Chat</span>
              </button>
            </div>
          </div>
        )}

        {/* === TRANSLATION MODE === */}
        {currentView === 'translation' && (
          <div className="max-w-xl mx-auto space-y-4">
             {/* Header */}
             <div className="text-center mb-6">
                {renderAvatar('medium', true)}
             </div>

             {/* Source */}
             <div className="bg-white p-4 rounded-3xl shadow-sm border border-purple-100 transition-shadow focus-within:shadow-md">
                <div className="flex justify-between items-center mb-2 px-1">
                   <label className="text-sm font-bold text-gray-500">{getLanguageLabel(sourceLang)}</label>
                   {sourceText && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleSpeakText(sourceText, sourceLang); }}
                        className="text-purple-400 hover:text-purple-600 transition-colors"
                      >
                         <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z" /></svg>
                      </button>
                   )}
                </div>
                <textarea
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder={getPlaceholder(sourceLang)}
                  className="w-full bg-transparent resize-none outline-none text-xl text-gray-800 placeholder-gray-300 min-h-[100px]"
                />
             </div>

             {/* Controls */}
             <div className="flex items-center justify-center gap-4">
                <button 
                  onClick={handleSwap}
                  className="p-3 bg-white border border-gray-200 rounded-full hover:bg-gray-50 transition-transform hover:rotate-180 text-gray-500"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" /></svg>
                </button>
                
                <button 
                  onClick={handleTranslate}
                  className="flex-1 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl font-bold shadow-lg shadow-purple-200 transform active:scale-95 transition-all"
                >
                  Translate
                </button>
             </div>

             {/* Target */}
             <div className="bg-purple-50 p-4 rounded-3xl shadow-inner border border-purple-100">
                <div className="flex justify-between items-center mb-2 px-1">
                   <label className="text-sm font-bold text-purple-400">{getLanguageLabel(targetLang)}</label>
                   {targetText && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleSpeakText(targetText, targetLang); }}
                        className="text-purple-400 hover:text-purple-600 transition-colors"
                      >
                         <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z" /></svg>
                      </button>
                   )}
                </div>
                <div className="w-full text-xl text-purple-900 min-h-[100px] whitespace-pre-wrap">
                   {targetText || <span className="text-purple-300 italic">Translation...</span>}
                </div>
             </div>

             {/* Mic Button */}
             <div className="flex justify-center mt-6">
                <button
                  onClick={handleMicToggle}
                  className={`relative p-6 rounded-full shadow-2xl transition-all duration-300 ${
                    status === AppStatus.RECORDING 
                    ? 'bg-red-500 scale-110 recording-active' 
                    : 'bg-gradient-to-r from-purple-500 to-indigo-500 hover:scale-105'
                  }`}
                >
                  <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
                </button>
             </div>
          </div>
        )}

        {/* === LIVE CONVERSATION MODE === */}
        {currentView === 'conversation' && (
          <div className="max-w-lg mx-auto flex flex-col items-center justify-center h-[calc(100vh-140px)]">
             <div className="mb-6 text-center space-y-4">
                {renderAvatar('medium', false)} 
                <h2 className="text-xl font-bold text-gray-800">
                  Speaking Practice with {currentAvatarName}
                </h2>
                <p className="text-gray-500 text-sm">Tap the mic to start speaking.</p>
             </div>

             <div className="w-32 h-32 sm:w-48 sm:h-48 relative flex items-center justify-center">
                <button
                  onClick={handleMicToggle}
                  className={`w-full h-full rounded-full flex flex-col items-center justify-center shadow-2xl transition-all duration-500 ${
                     status === AppStatus.RECORDING 
                     ? 'bg-red-500 recording-active scale-105' 
                     : status === AppStatus.SPEAKING
                     ? 'bg-green-500 scale-100'
                     : 'bg-gradient-to-tr from-purple-600 to-blue-600 hover:scale-105'
                  }`}
                >
                   {status === AppStatus.RECORDING ? (
                      <>
                        <div className="w-6 h-6 bg-white rounded-md animate-pulse mb-1"></div>
                        <span className="text-white font-bold tracking-widest text-[10px] animate-pulse">LISTENING...</span>
                      </>
                   ) : status === AppStatus.SPEAKING ? (
                       <>
                         <div className="flex gap-1 h-5 items-end mb-1">
                           <div className="w-1.5 bg-white animate-[bounce_1s_infinite] h-3"></div>
                           <div className="w-1.5 bg-white animate-[bounce_1.2s_infinite] h-5"></div>
                           <div className="w-1.5 bg-white animate-[bounce_0.8s_infinite] h-4"></div>
                           <div className="w-1.5 bg-white animate-[bounce_1.1s_infinite] h-2"></div>
                         </div>
                         <span className="text-white font-bold tracking-widest text-[10px]">SPEAKING...</span>
                       </>
                   ) : (
                      <>
                        <svg className="w-12 h-12 text-white mb-1" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
                        <span className="text-white/80 font-medium text-xs">Tap to Speak</span>
                      </>
                   )}
                </button>
             </div>
             
             {/* Chat Transcript Hint */}
             <div className="mt-8 text-center px-4 w-full">
               {chatMessages.length > 0 && (
                 <div className="bg-white/80 backdrop-blur p-4 rounded-xl shadow-sm border border-gray-100 max-h-32 overflow-y-auto text-xs text-gray-600">
                    <p className="italic">"{chatMessages[chatMessages.length - 1].text}"</p>
                 </div>
               )}
             </div>
          </div>
        )}

        {/* === GRAMMAR CORRECTION MODE === */}
        {currentView === 'grammar_correction' && (
           <div className="max-w-xl mx-auto space-y-6">
              {/* Tabs */}
              <div className="flex p-1 bg-gray-200 rounded-xl">
                 <button 
                   onClick={() => setGrammarMode('challenge')}
                   className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${grammarMode === 'challenge' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                 >
                   Challenge Me ⚡
                 </button>
                 <button 
                   onClick={() => setGrammarMode('check')}
                   className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${grammarMode === 'check' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                 >
                   Check My Text 🔍
                 </button>
              </div>

              {/* CHALLENGE TAB */}
              {grammarMode === 'challenge' && (
                 <div className="space-y-6 animate-slide-in">
                    {challengeData ? (
                       <>
                         <div className="bg-white p-6 rounded-2xl shadow-sm border border-purple-100 relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-2 h-full bg-red-400"></div>
                            <span className="text-xs font-bold text-gray-400 uppercase tracking-wide">Find the mistake</span>
                            <p className="text-xl font-medium text-gray-800 mt-2">"{challengeData.incorrectSentence}"</p>
                            <p className="text-sm text-purple-500 mt-2 italic flex items-center gap-1">
                               <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                               Hint: {challengeData.hint}
                            </p>
                         </div>

                         <div className="space-y-3">
                            <input 
                              type="text" 
                              value={challengeInput}
                              onChange={(e) => setChallengeInput(e.target.value)}
                              placeholder="Type the corrected sentence..."
                              className="w-full p-4 bg-white border border-gray-200 rounded-xl focus:border-purple-400 focus:ring-2 focus:ring-purple-100 outline-none transition-all"
                            />
                            <button 
                              onClick={handleCheckChallenge}
                              className="w-full py-3 bg-purple-600 text-white font-bold rounded-xl shadow-md hover:bg-purple-700 transition-colors"
                            >
                               Check Answer
                            </button>
                         </div>

                         {challengeResult && (
                            <div className={`p-4 rounded-xl border-l-4 ${challengeResult.isCorrect ? 'bg-green-50 border-green-500' : 'bg-red-50 border-red-500'} animate-slide-in`}>
                               <div className="flex items-center gap-2 font-bold mb-1">
                                  {challengeResult.isCorrect ? (
                                     <span className="text-green-700">Correct! 🎉</span>
                                  ) : (
                                     <span className="text-red-700">Not quite...</span>
                                  )}
                               </div>
                               <p className="text-gray-800 text-sm">{challengeResult.userFeedback}</p>
                               <div className="mt-3 text-sm bg-white/50 p-3 rounded-lg">
                                  <span className="font-bold text-gray-500 text-xs uppercase block">Explanation</span>
                                  {challengeResult.explanation}
                               </div>
                               
                               <button onClick={loadNewChallenge} className="mt-4 text-purple-600 font-bold text-sm hover:underline">
                                  Next Challenge →
                               </button>
                            </div>
                         )}
                       </>
                    ) : (
                       <div className="py-10 text-center text-gray-500 animate-pulse">
                          Generating grammar challenge...
                       </div>
                    )}
                 </div>
              )}

              {/* CHECK TAB */}
              {grammarMode === 'check' && (
                 <div className="space-y-4 animate-slide-in">
                    <textarea 
                      value={checkInput}
                      onChange={(e) => setCheckInput(e.target.value)}
                      placeholder="Type any English sentence here to check for grammar errors..."
                      className="w-full p-4 h-32 bg-white border border-gray-200 rounded-xl focus:border-purple-400 focus:ring-2 focus:ring-purple-100 outline-none resize-none transition-all"
                    />
                    <div className="flex gap-2">
                       <button onClick={handleMicToggle} className={`p-3 rounded-xl transition-colors ${status === AppStatus.RECORDING ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
                       </button>
                       <button 
                         onClick={handleCheckGrammar}
                         className="flex-1 py-3 bg-purple-600 text-white font-bold rounded-xl shadow-md hover:bg-purple-700 transition-colors"
                       >
                          Analyze Grammar
                       </button>
                    </div>

                    {checkResult && (
                       <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mt-4 animate-slide-in">
                          {checkResult.isCorrect ? (
                             <div className="flex items-center gap-3 text-green-600 font-bold mb-2">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                Perfect! No errors found.
                             </div>
                          ) : (
                             <div className="space-y-4">
                                <div className="text-red-500 font-bold flex items-center gap-2">
                                   <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                                   Found {checkResult.errors.length} issue{checkResult.errors.length > 1 ? 's' : ''}
                                </div>
                                <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                                   <span className="text-xs font-bold text-green-600 uppercase block mb-1">Better Version</span>
                                   <p className="text-green-900 font-medium">{checkResult.corrected}</p>
                                </div>
                                <div>
                                   <span className="text-xs font-bold text-gray-400 uppercase">Analysis</span>
                                   <p className="text-gray-600 text-sm mt-1">{checkResult.explanation}</p>
                                </div>
                             </div>
                          )}
                       </div>
                    )}
                 </div>
              )}
           </div>
        )}

        {/* === WORD OF THE DAY VIEW (FULL SCREEN) === */}
        {currentView === 'word_of_day' && (
           <div className="max-w-2xl mx-auto space-y-6">
              <div className="flex justify-between items-center mb-4">
                 <h2 className="text-2xl font-bold text-gray-800">Word of the Day 📚</h2>
                 <button 
                   onClick={() => fetchWotd(true)} 
                   className="flex items-center gap-2 text-sm font-medium text-purple-600 hover:bg-purple-50 px-3 py-2 rounded-lg transition-colors"
                 >
                    <svg className={`w-4 h-4 ${status === AppStatus.LOADING_WOTD ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Refresh Word
                 </button>
              </div>

             <div className="bg-white rounded-3xl shadow-xl border border-purple-100 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-8 py-4 flex justify-between items-center text-white">
                    <h3 className="font-bold text-lg">Daily Discovery</h3>
                    <span className="bg-white/20 backdrop-blur-sm px-3 py-1 rounded-lg font-mono text-sm border border-white/30">Level: {cefrLevel}</span>
                </div>
                
                <div className="p-8">
                  {wotd ? (
                    <div className="space-y-8">
                      {/* Image & Main Word */}
                      <div className="flex flex-col items-center text-center space-y-6">
                         {wotdImage ? (
                           <div className="w-32 h-32 sm:w-48 sm:h-48 rounded-3xl overflow-hidden shadow-lg border-4 border-purple-50">
                             <img src={wotdImage} alt={wotd.word} className="w-full h-full object-cover transform hover:scale-105 transition-transform duration-500" />
                           </div>
                         ) : (
                           <div className="w-32 h-32 sm:w-48 sm:h-48 rounded-3xl bg-gray-100 animate-pulse flex items-center justify-center">
                             <svg className="w-12 h-12 text-gray-300" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" /></svg>
                           </div>
                         )}

                         <div>
                            <div className="flex items-center justify-center gap-3">
                              <h1 className="text-3xl sm:text-5xl font-black text-gray-900 tracking-tight">{wotd.word}</h1>
                              <button 
                                onClick={(e) => { e.stopPropagation(); handleSpeakText(wotd.word, 'en'); }}
                                className="p-3 bg-purple-100 hover:bg-purple-200 text-purple-600 rounded-full transition-colors"
                              >
                                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z" /></svg>
                              </button>
                            </div>
                            <div className="mt-2 flex items-center justify-center gap-3 text-gray-500 font-mono">
                               <span>{wotd.pronunciation}</span>
                               <span className="w-1.5 h-1.5 bg-gray-300 rounded-full"></span>
                               <span className="uppercase text-sm font-bold bg-gray-100 px-2 py-0.5 rounded text-gray-500">{wotd.type}</span>
                            </div>
                         </div>
                      </div>
                      
                      {/* Definitions */}
                      <div className="bg-purple-50 rounded-2xl p-6 space-y-3 text-center border border-purple-100">
                          <p className="text-gray-800 font-medium text-base sm:text-xl leading-relaxed">{wotd.englishDefinition}</p>
                          <p className="text-purple-600 italic">{wotd.turkishDefinition}</p>
                      </div>
                      
                      {/* Examples */}
                      <div className="space-y-4">
                          <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wide text-center">Example Sentences</h4>
                          <div className="grid gap-4">
                            {wotd.exampleSentences.map((sentence, idx) => (
                               <div key={idx} className="bg-white p-4 rounded-xl border-l-4 border-indigo-400 shadow-sm hover:shadow-md transition-shadow">
                                  <div className="flex justify-between items-start gap-4">
                                     <div className="flex-1">
                                        <p className="text-gray-900 font-medium text-sm sm:text-lg">"{sentence}"</p>
                                        <p className="text-gray-500 mt-1 text-sm">{wotd.exampleTranslations[idx]}</p>
                                     </div>
                                     <button 
                                        onClick={(e) => { e.stopPropagation(); handleSpeakText(sentence, 'en'); }}
                                        className="p-2 text-indigo-400 hover:bg-indigo-50 rounded-lg"
                                     >
                                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
                                     </button>
                                  </div>
                               </div>
                            ))}
                          </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-20 flex flex-col items-center justify-center text-center space-y-4">
                       <div className="relative">
                          <div className="w-16 h-16 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin"></div>
                       </div>
                       <p className="text-gray-500 font-medium animate-pulse">Curating a {cefrLevel} word for you...</p>
                    </div>
                  )}
                </div>
             </div>
           </div>
        )}

         {/* === FLASHCARD MODE === */}
         {currentView === 'flashcard' && (
           <div className="max-w-xl mx-auto h-[calc(100vh-140px)] flex flex-col items-center">
              {/* Topic Selection */}
              {!selectedTopic ? (
                <div className="w-full space-y-6 text-center animate-slide-in">
                   <h2 className="text-2xl font-bold text-gray-800">Select a Topic 🧠</h2>
                   <div className="grid grid-cols-2 gap-4">
                     {FLASHCARD_TOPICS.map(topic => (
                       <button
                         key={topic}
                         onClick={() => handleLoadDeck(topic)}
                         className="p-6 bg-white border border-purple-100 rounded-2xl shadow-sm hover:shadow-lg hover:border-purple-300 transition-all transform hover:-translate-y-1 flex flex-col items-center justify-center gap-2 group"
                       >
                         <span className="text-3xl group-hover:scale-110 transition-transform">
                            {topic === 'Business' && '💼'}
                            {topic === 'Travel' && '✈️'}
                            {topic === 'Technology' && '💻'}
                            {topic === 'Food' && '🍔'}
                            {topic === 'Social' && '🗣️'}
                            {topic === 'Health' && '🏥'}
                            {topic === 'Education' && '🎓'}
                            {topic === 'Environment' && '🌿'}
                         </span>
                         <span className="font-bold text-gray-700 group-hover:text-purple-600">{topic}</span>
                       </button>
                     ))}
                   </div>
                   {status === AppStatus.LOADING_FLASHCARDS && (
                     <div className="mt-4 flex items-center justify-center gap-2 text-purple-600">
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-purple-600"></div>
                        Generating 10 new cards...
                     </div>
                   )}
                </div>
              ) : (
                // Flashcard Study View
                <div className="w-full flex flex-col items-center flex-grow py-4 animate-slide-in">
                   {/* Header */}
                   <div className="w-full flex justify-between items-center mb-6">
                      <button onClick={() => setSelectedTopic(null)} className="text-gray-400 hover:text-gray-600 flex items-center gap-1 text-sm">
                        ← Back
                      </button>
                      <span className="font-bold text-purple-800 bg-purple-100 px-3 py-1 rounded-full text-xs">
                        {selectedTopic} • {currentCardIndex + 1}/{flashcards.length}
                      </span>
                   </div>

                   {/* Card Container */}
                   {flashcards.length > 0 ? (
                     <div className="perspective-1000 w-full max-w-sm h-64 sm:h-72 cursor-pointer group" onClick={() => setIsFlipped(!isFlipped)}>
                        <div className={`relative w-full h-full text-center transition-transform duration-700 transform-style-3d ${isFlipped ? 'rotate-y-180' : ''}`}>
                           
                           {/* FRONT */}
                           <div className="absolute w-full h-full bg-white rounded-3xl shadow-xl border-b-8 border-purple-500 backface-hidden flex flex-col items-center justify-center p-6">
                              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Word</span>
                              <h2 className="text-3xl sm:text-4xl font-black text-gray-900 mb-2">{flashcards[currentCardIndex].word}</h2>
                              <div className="flex items-center gap-2 text-gray-500 font-mono text-sm sm:text-base mb-4">
                                 <span>{flashcards[currentCardIndex].pronunciation}</span>
                                 <button 
                                   onClick={(e) => { e.stopPropagation(); handleSpeakText(flashcards[currentCardIndex].word, 'en'); }}
                                   className="p-1 text-purple-500 hover:bg-purple-50 rounded-full"
                                 >
                                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z" /></svg>
                                 </button>
                              </div>
                              <div className="space-y-1 w-full">
                                 <p className="text-[10px] text-gray-400 font-bold uppercase">Synonyms</p>
                                 <div className="flex flex-wrap justify-center gap-1.5">
                                    {flashcards[currentCardIndex].synonyms.map(syn => (
                                      <span key={syn} className="bg-gray-100 px-2 py-0.5 rounded-full text-[10px] sm:text-xs text-gray-600">{syn}</span>
                                    ))}
                                 </div>
                              </div>
                              <div className="absolute bottom-4 text-gray-300 text-xs animate-bounce">Tap to flip ↺</div>
                           </div>

                           {/* BACK */}
                           <div className="absolute w-full h-full bg-gradient-to-br from-purple-600 to-indigo-700 rounded-3xl shadow-xl text-white rotate-y-180 backface-hidden flex flex-col items-center justify-center p-6">
                              <span className="text-xs font-bold text-purple-200 uppercase tracking-widest mb-1">Meaning</span>
                              <h3 className="text-xl sm:text-2xl font-bold mb-4">{flashcards[currentCardIndex].turkishDefinition}</h3>
                              <span className="text-[10px] font-bold text-purple-300 uppercase tracking-wide mb-1">Example</span>
                              
                              <div className="bg-white/10 p-3 rounded-xl backdrop-blur-sm border border-white/20 w-full">
                                 <p className="font-medium text-sm leading-snug">"{flashcards[currentCardIndex].contextSentence}"</p>
                              </div>
                              <div className="mt-4">
                                <span className="italic text-purple-200 text-xs">({flashcards[currentCardIndex].type})</span>
                              </div>
                           </div>
                        </div>
                     </div>
                   ) : (
                     <div className="flex-grow flex items-center justify-center">
                        <div className="animate-spin h-8 w-8 border-4 border-purple-200 border-t-purple-600 rounded-full"></div>
                     </div>
                   )}

                   {/* Controls */}
                   {flashcards.length > 0 && (
                     <div className="flex gap-4 mt-8 w-full max-w-sm">
                        <button 
                          onClick={() => handleNextCard(true)}
                          className="flex-1 py-3 bg-orange-100 text-orange-600 font-bold rounded-2xl hover:bg-orange-200 transition-colors text-sm"
                        >
                           Study Again
                        </button>
                        <button 
                          onClick={() => handleNextCard(false)}
                          className="flex-1 py-3 bg-green-100 text-green-600 font-bold rounded-2xl hover:bg-green-200 transition-colors text-sm"
                        >
                           Got it!
                        </button>
                     </div>
                   )}
                   
                   {/* Load More Option */}
                   {flashcards.length > 0 && currentCardIndex === flashcards.length - 1 && (
                      <button onClick={() => handleLoadDeck(selectedTopic || 'General')} className="mt-4 text-purple-500 underline text-xs">
                        Generate new cards
                      </button>
                   )}
                </div>
              )}
           </div>
         )}
        
        {/* === TEST VIEW (QUIZ / IELTS) === */}
        {(currentView.startsWith('quiz_') || currentView.startsWith('ielts_')) && (
          <div className="max-w-2xl mx-auto space-y-6">
             {/* Header */}
             <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm">
                 <h2 className="text-xl font-bold text-gray-800 capitalize">
                   {currentView.replace(/_/g, ' ').replace('quiz ', '')} Test
                 </h2>
                 <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs font-bold">{cefrLevel}</span>
             </div>

             {/* Content */}
             {testData ? (
                <div className="space-y-6 animate-slide-in">
                   {/* Title & Description */}
                   {testData.title && (
                     <div className="bg-purple-50 border-l-4 border-purple-500 p-4 rounded-r-xl">
                       <h3 className="font-bold text-purple-900">{testData.title}</h3>
                     </div>
                   )}

                   {/* Reading Passage or Prompt */}
                   {testData.content && (
                     <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                        <div className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2">
                           {testData.type === 'reading' ? 'Passage' : testData.type === 'listening' ? 'Script' : 'Instructions'}
                        </div>
                        <div className="prose prose-purple max-w-none text-gray-700 leading-relaxed max-h-60 overflow-y-auto pr-2">
                           {testData.content.split('\n').map((line, i) => <p key={i}>{line}</p>)}
                        </div>
                        {testData.type === 'listening' && (
                           <button 
                             onClick={() => handleSpeakText(testData.content!, 'en')}
                             className="mt-4 flex items-center gap-2 text-sm font-bold text-purple-600 hover:text-purple-700"
                           >
                              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z" /></svg>
                              Play Audio
                           </button>
                        )}
                     </div>
                   )}

                   {/* QUIZ / READING / LISTENING Questions */}
                   {testData.questions && testData.questions.length > 0 && (
                      <div className="space-y-4">
                         {testData.questions.map((q, idx) => (
                            <div key={q.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                               <div className="flex gap-3 mb-4">
                                  <span className="font-bold text-gray-300">Q{idx+1}</span>
                                  <p className="font-medium text-gray-800 text-lg">{q.question}</p>
                                </div>
                                
                                <div className="space-y-2 pl-8">
                                   {q.options.map((opt) => {
                                      const isSelected = userAnswers[q.id] === opt;
                                      const isCorrect = q.correctAnswer === opt;
                                      const showResult = testSubmitted;
                                      
                                      let itemClass = "border-gray-200 hover:bg-gray-50";
                                      if (showResult) {
                                         if (isCorrect) itemClass = "border-green-300 bg-green-50 text-green-800";
                                         else if (isSelected && !isCorrect) itemClass = "border-red-300 bg-red-50 text-red-800";
                                      } else if (isSelected) {
                                         itemClass = "border-purple-500 bg-purple-50 text-purple-900";
                                      }

                                      return (
                                        <button
                                          key={opt}
                                          onClick={() => !testSubmitted && setUserAnswers(prev => ({...prev, [q.id]: opt}))}
                                          className={`w-full text-left p-3 rounded-xl border-2 transition-all ${itemClass}`}
                                          disabled={testSubmitted}
                                        >
                                           <div className="flex items-center justify-between">
                                              <span>{opt}</span>
                                              {showResult && isCorrect && <span className="text-green-600">✓</span>}
                                              {showResult && isSelected && !isCorrect && <span className="text-red-500">✗</span>}
                                           </div>
                                        </button>
                                      );
                                   })}
                                </div>

                                {testSubmitted && (
                                   <div className="mt-4 pl-8 text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
                                      <span className="font-bold">Explanation:</span> {q.explanation}
                                   </div>
                                )}
                            </div>
                         ))}
                      </div>
                   )}
                   
                   {/* WRITING / SPEAKING Input */}
                   {(testData.type === 'writing' || testData.type === 'speaking') && (
                      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                         <div className="text-xs font-bold text-gray-400 uppercase tracking-wide">Your Response</div>
                         <textarea
                            value={testInput}
                            onChange={(e) => setTestInput(e.target.value)}
                            placeholder={testData.type === 'writing' ? "Type your essay here..." : "Your spoken text will appear here..."}
                            rows={8}
                            className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl focus:border-purple-300 focus:bg-white transition-all resize-none"
                            readOnly={testSubmitted}
                         />
                         
                         {testData.type === 'speaking' && (
                             <button
                                onClick={handleMicToggle}
                                className={`w-full p-4 rounded-xl flex items-center justify-center gap-2 font-bold transition-all ${status === AppStatus.RECORDING ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                                disabled={testSubmitted}
                             >
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
                                {status === AppStatus.RECORDING ? 'Recording...' : 'Record Answer'}
                             </button>
                         )}

                         {testSubmitted && testFeedback && (
                            <div className="mt-4 bg-purple-50 p-4 rounded-xl border border-purple-100">
                               <h4 className="font-bold text-purple-900 mb-2">AI Feedback</h4>
                               <p className="text-gray-700 text-sm mb-2">{testFeedback.explanation}</p>
                               {testFeedback.errors.length > 0 && (
                                  <ul className="list-disc list-inside text-xs text-red-600">
                                     {testFeedback.errors.map((err, i) => <li key={i}>{err}</li>)}
                                  </ul>
                               )}
                               {!testFeedback.isCorrect && (
                                 <div className="mt-2 text-sm bg-white p-2 rounded border border-gray-100">
                                    <span className="font-bold text-gray-500 block text-xs uppercase">Improved Version:</span>
                                    {testFeedback.corrected}
                                 </div>
                               )}
                            </div>
                         )}
                      </div>
                   )}

                   {/* Submit Button */}
                   {!testSubmitted && (
                     <button
                       onClick={handleSubmitTest}
                       className="w-full py-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold rounded-2xl shadow-lg hover:shadow-xl transform active:scale-95 transition-all"
                     >
                        Submit Test
                     </button>
                   )}

                   {testSubmitted && (
                      <button
                        onClick={handleLoadTest}
                        className="w-full py-4 bg-gray-100 text-gray-600 font-bold rounded-2xl hover:bg-gray-200 transition-all"
                      >
                         Generate New Test
                      </button>
                   )}
                </div>
             ) : (
                <div className="flex flex-col items-center justify-center py-20">
                   <div className="relative mb-4">
                     <div className="w-16 h-16 border-4 border-purple-100 border-t-purple-600 rounded-full animate-spin"></div>
                   </div>
                   <p className="text-gray-500 animate-pulse">Generating your personalized test...</p>
                </div>
             )}
          </div>
        )}

        {/* === ROLE PLAY MODE === */}
        {currentView.startsWith('roleplay_') && (
          <div className="relative w-full h-[calc(100vh-80px)] overflow-hidden rounded-2xl bg-black">
            {/* Background Scene */}
            {sceneImage ? (
              <div className="absolute inset-0 z-0">
                <img 
                  src={sceneImage} 
                  alt="Scenario Background" 
                  className="w-full h-full object-cover opacity-60 animate-slow-pan" 
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/40"></div>
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-900 z-0">
                 <div className="text-center space-y-4">
                    <div className="animate-spin w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full mx-auto"></div>
                    <p className="text-purple-300 animate-pulse">Creating Cinematic Scene...</p>
                 </div>
              </div>
            )}

            {/* Content Overlay */}
            <div className="relative z-10 h-full flex flex-col justify-between p-4">
               {/* Header */}
               <div className="flex justify-between items-center">
                  <div className="bg-black/40 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 text-white">
                     <span className="text-xs font-bold uppercase tracking-widest text-purple-300 mr-2">Scenario</span>
                     <span className="font-bold capitalize">{currentScenario}</span>
                  </div>
                  <button onClick={() => setCurrentView('home')} className="p-2 bg-black/40 rounded-full text-white/80 hover:text-white">
                     <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
               </div>

               {/* Chat Area */}
               <div className="flex-1 overflow-y-auto space-y-4 p-4 my-4" ref={chatBottomRef}>
                  {chatMessages.map((msg, idx) => (
                     <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] p-4 rounded-2xl backdrop-blur-sm border ${
                           msg.role === 'user' 
                           ? 'bg-purple-600/80 border-purple-500/50 text-white rounded-tr-none' 
                           : 'bg-black/60 border-white/10 text-gray-100 rounded-tl-none'
                        }`}>
                           <p className="text-sm sm:text-base">{msg.text}</p>
                        </div>
                     </div>
                  ))}
                  {status === AppStatus.TRANSLATING && (
                     <div className="flex justify-start">
                        <div className="bg-black/60 border border-white/10 p-4 rounded-2xl rounded-tl-none flex gap-2">
                           <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce"></div>
                           <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce delay-100"></div>
                           <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce delay-200"></div>
                        </div>
                     </div>
                  )}
               </div>

               {/* Controls */}
               <div className="flex justify-center pb-4">
                  <button
                    onClick={handleMicToggle}
                    className={`p-6 rounded-full shadow-2xl border-4 transition-all transform active:scale-95 ${
                       status === AppStatus.RECORDING 
                       ? 'bg-red-500 border-red-400 scale-110' 
                       : 'bg-white/10 backdrop-blur-md border-white/20 hover:bg-white/20'
                    }`}
                  >
                     {status === AppStatus.RECORDING ? (
                        <div className="w-8 h-8 flex items-center justify-center gap-1">
                           <div className="w-1 h-4 bg-white animate-pulse"></div>
                           <div className="w-1 h-6 bg-white animate-pulse delay-75"></div>
                           <div className="w-1 h-4 bg-white animate-pulse delay-150"></div>
                        </div>
                     ) : (
                        <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" /></svg>
                     )}
                  </button>
               </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

const MenuLink = ({ label, subLabel, active, onClick, icon }: { label: string, subLabel?: string, active?: boolean, onClick: () => void, icon: React.ReactNode }) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
      active 
      ? 'bg-purple-100 text-purple-800 shadow-sm' 
      : 'hover:bg-gray-50 text-gray-700'
    }`}
  >
    <div className={`p-2 rounded-lg ${active ? 'bg-white text-purple-600' : 'bg-gray-100 text-gray-500'}`}>
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        {icon}
      </svg>
    </div>
    <div className="text-left">
      <div className={`font-semibold ${active ? 'text-purple-900' : 'text-gray-900'}`}>{label}</div>
      {subLabel && <div className={`text-xs ${active ? 'text-purple-700' : 'text-gray-500'}`}>{subLabel}</div>}
    </div>
  </button>
);

const RolePlayLink = ({ label, onClick }: { label: string, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className="w-full text-left px-4 py-2.5 text-sm text-gray-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors flex items-center gap-2"
  >
    <span className="w-1.5 h-1.5 rounded-full bg-purple-300"></span>
    {label}
  </button>
);

const SubMenuLink = ({ label, onClick }: { label: string, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className="w-full text-left pl-8 pr-4 py-2 text-xs sm:text-sm text-gray-500 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors flex items-center gap-2"
  >
    <span className="w-1 h-1 rounded-full bg-gray-300"></span>
    {label}
  </button>
);

export default App;
