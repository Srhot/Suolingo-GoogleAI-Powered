
import { GoogleGenAI, Modality, Type, Chat } from "@google/genai";
import { LanguageCode, Gender, CEFRLevel, WordOfTheDayData, Message, GrammarChallenge, GrammarChallengeResult, GrammarAnalysisResult, Flashcard, GeneratedTest, ViewMode } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// Default avatars (SVGs) to ensure instant loading and no quota errors
const DEFAULT_AVATARS = {
  female: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="%23f3d2c1"/><stop offset="100%" stop-color="%23eebb99"/></linearGradient><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23f3e8ff"/><stop offset="100%" stop-color="%23ffffff"/></linearGradient></defs><rect width="400" height="400" fill="url(%23bg)"/><circle cx="200" cy="180" r="90" fill="url(%23skin)"/><path d="M110 350 Q200 450 290 350 L290 400 L110 400 Z" fill="%237c3aed"/><path d="M100 150 Q200 50 300 150 Q320 250 300 300 L100 300 Q80 250 100 150" fill="%234c1d95"/><circle cx="170" cy="170" r="10" fill="%23333"/><circle cx="230" cy="170" r="10" fill="%23333"/><path d="M180 220 Q200 240 220 220" stroke="%23c2410c" stroke-width="4" fill="none"/></svg>`,
  male: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="%23f5d0b0"/><stop offset="100%" stop-color="%23eac096"/></linearGradient><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23e0f2fe"/><stop offset="100%" stop-color="%23ffffff"/></linearGradient></defs><rect width="400" height="400" fill="url(%23bg)"/><circle cx="200" cy="190" r="90" fill="url(%23skin)"/><path d="M90 360 Q200 460 310 360 L310 400 L90 400 Z" fill="%231e40af"/><path d="M100 180 Q200 100 300 180 L300 140 Q200 60 100 140 Z" fill="%231e3a8a"/><circle cx="170" cy="180" r="10" fill="%23333"/><circle cx="230" cy="180" r="10" fill="%23333"/><path d="M180 230 Q200 250 220 230" stroke="%239a3412" stroke-width="4" fill="none"/></svg>`
};

/**
 * Returns an AI generated avatar or falls back to static SVG on error
 */
export async function generateAvatar(gender: Gender): Promise<string> {
  try {
    // Prompt updated for "Young, Sexy/Handsome" request
    const genderTerm = gender === 'female' ? 'young woman' : 'young man';
    
    // Using descriptors that imply attractiveness without triggering strict safety filters
    const features = gender === 'female' 
      ? 'stunningly beautiful face, gorgeous model-like appearance, elegant and attractive, perfect skin' 
      : 'very handsome face, charismatic, sharp jawline, fit model-like appearance';

    const prompt = `Hyper-realistic portrait of a friendly ${genderTerm} language teacher. 
    ${features}.
    Real human face, highly detailed skin texture, professional headshot photography.
    Lighting: Soft cinematic lighting, bokeh background.
    Style: 8k resolution, photorealistic, DSLR quality.
    Expression: Warm, welcoming smile, looking directly at camera.`;

    // Attempt to use the Image Generation model
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-image-preview',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1",
          imageSize: "1K"
        }
      }
    });

    // Extract image
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    
    // If no image part found, throw to trigger fallback
    throw new Error("No image data in response");

  } catch (error) {
    console.warn(`Avatar generation failed for ${gender}, using fallback.`, error);
    // Mark as fallback so App knows not to cache it permanently if possible
    return DEFAULT_AVATARS[gender] + "#fallback"; 
  }
}

/**
 * Generates an educational illustration for the word of the day
 */
export async function generateIllustration(description: string): Promise<string | null> {
  try {
    const prompt = `Create a clean, modern, flat vector art style illustration representing the concept: "${description}". 
    Style: Educational, minimalist, soft pastel colors (purple, orange, white), white background. 
    No text in the image. High quality icon or spot illustration.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Illustration generation failed", error);
    return null;
  }
}

/**
 * Generates a cinematic background scene for Role-Play
 */
export async function generateSceneImage(scenario: string): Promise<string | null> {
  try {
    const prompt = `Cinematic, photorealistic, 8k resolution shot of a ${scenario} environment from a first-person perspective.
    The background should look like a high-quality video frame.
    Lighting: Atmospheric, professional cinematography.
    Focus: Sharp details, slight depth of field.
    No text overlay.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-image-preview',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: "16:9",
          imageSize: "1K" // Using 1K for speed, 3 Pro Image supports up to 4K if needed
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Scene generation failed", error);
    return null;
  }
}

/**
 * Translates text using Gemini Flash Lite for ULTRA LOW LATENCY
 */
export async function translateText(text: string, from: LanguageCode, to: LanguageCode, level: CEFRLevel = 'B1'): Promise<string> {
  if (!text.trim()) return '';

  const fromLang = from === 'tr' ? 'Turkish' : 'English';
  const toLang = to === 'tr' ? 'Turkish' : 'English';

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-flash-lite-latest', 
      contents: `Task: Translate [${fromLang} -> ${toLang}].
Context: CEFR Level ${level} (Use vocabulary and sentence structures appropriate for this level).
Input: "${text}"
Output: Only the translation.`,
    });

    const result = response.text?.trim();
    if (!result) throw new Error('Empty translation received');
    return result;
  } catch (error) {
    console.error("Translation error:", error);
    throw error;
  }
}

/**
 * Transcribes audio and DETECTS language.
 */
export async function transcribeAudio(base64Audio: string, mimeType: string): Promise<{ text: string, detectedLanguage: LanguageCode }> {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Audio
            }
          },
          {
            text: `Transcribe this audio. 
IMPORTANT: Detect if the spoken language is Turkish ('tr') or English ('en').
Return JSON format: { "text": "transcribed text...", "detectedLanguage": "tr" or "en" }`
          }
        ]
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING, enum: ['tr', 'en'] }
          },
          required: ['text', 'detectedLanguage']
        }
      }
    });
    
    if (!response.text) throw new Error('Could not transcribe audio - Empty response');
    
    // Cleanup markdown code blocks if present (e.g. ```json ... ```)
    let cleanJson = response.text.trim();
    if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
    }

    try {
      const result = JSON.parse(cleanJson);
      return {
        text: result.text,
        detectedLanguage: result.detectedLanguage as LanguageCode
      };
    } catch (e) {
      console.error("JSON Parse error in transcription. Raw text:", response.text, e);
      // Fallback: If JSON parsing fails, return raw text and default to TR
      return { text: cleanJson, detectedLanguage: 'tr' }; 
    }
  } catch (error) {
    console.error("Transcription API error:", error);
    throw error;
  }
}

/**
 * Generates speech from text using Gemini 2.5 Flash TTS
 */
export async function generateSpeech(text: string, language: LanguageCode, gender: Gender, level: CEFRLevel = 'B1'): Promise<string> {
  if (!text.trim()) throw new Error('No text to speak');

  const voiceName = gender === 'female' ? 'Kore' : 'Fenrir';
  
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-preview-tts',
    contents: [{ parts: [{ text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName }
        }
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error('Failed to generate speech audio');
  
  return base64Audio;
}

/**
 * Generates Word of the Day
 */
export async function getWordOfTheDay(level: CEFRLevel): Promise<WordOfTheDayData> {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Generate a random English "Word of the Day" suitable for a student at CEFR Level ${level}.
    The word must be appropriate difficulty for this specific level (e.g., A1 = basic, C2 = sophisticated).
    
    Return a JSON object with:
    - word: The word itself.
    - pronunciation: IPA pronunciation.
    - type: Part of speech (noun, verb, etc).
    - englishDefinition: A clear definition in English.
    - turkishDefinition: A clear explanation/definition in Turkish.
    - exampleSentences: An array of 2 distinct example sentences in English using the word.
    - exampleTranslations: An array of 2 Turkish translations corresponding to the example sentences.
    `,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          pronunciation: { type: Type.STRING },
          type: { type: Type.STRING },
          englishDefinition: { type: Type.STRING },
          turkishDefinition: { type: Type.STRING },
          exampleSentences: { type: Type.ARRAY, items: { type: Type.STRING } },
          exampleTranslations: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ['word', 'pronunciation', 'type', 'englishDefinition', 'turkishDefinition', 'exampleSentences', 'exampleTranslations']
      }
    }
  });

  if (!response.text) throw new Error("Failed to generate WOTD");
  
  // Cleanup markdown code blocks if present
  let cleanJson = response.text.trim();
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
  }

  return JSON.parse(cleanJson) as WordOfTheDayData;
}

/**
 * Handles Conversation Mode logic using Chat API
 * Also handles Role-Play scenarios if 'scenario' is provided
 */
export async function getChatResponse(
  history: Message[], 
  newMessage: string, 
  level: CEFRLevel, 
  gender: Gender,
  scenario?: string
): Promise<string> {
  
  let teacherName = gender === 'female' ? 'Maya' : 'Atlas';
  let systemPrompt = '';

  if (scenario) {
    // Role-Play Prompt
    systemPrompt = `You are a character in a ${scenario} scenario.
    Your role is to interact with the user (a customer/client/patient) naturally.
    Target Student Level: ${level}.
    
    RULES:
    1. Stay in character 100%. Don't act like a teacher, act like the role (e.g., waiter, receptionist).
    2. Keep responses SHORT and natural for spoken conversation (max 1-2 sentences).
    3. Use vocabulary appropriate for ${level}.
    4. Move the scenario forward (ask what they want, ask for ID, etc.).`;
  } else {
    // Standard Teacher Prompt
    systemPrompt = `You are ${teacherName}, a friendly English teacher.
    Target Student Level: ${level}.
    
    RULES:
    1. STRICTLY ADHERE to vocabulary and grammar complexity suitable for ${level}.
    2. Act like you are on a phone call.
    3. Keep responses SHORT and spoken-style (max 1-2 sentences).
    4. Ask simple questions to keep the chat moving.
    5. Correct mistakes gently but briefly.`;
  }
  
  const chat: Chat = ai.chats.create({
    model: 'gemini-2.5-flash', 
    config: {
      systemInstruction: systemPrompt,
    },
    history: history.map(h => ({
      role: h.role,
      parts: [{ text: h.text }]
    }))
  });

  const response = await chat.sendMessage({ message: newMessage });
  return response.text;
}

/**
 * GRAMMAR MODE: Generates a sentence with a specific error
 */
export async function getGrammarChallenge(level: CEFRLevel): Promise<GrammarChallenge> {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Generate a single English sentence appropriate for CEFR Level ${level} that contains ONE distinct grammatical error.
    The vocabulary and sentence structure MUST be typical for ${level}. Do not make it too hard or too easy.
    The error should be a common mistake for learners at this level.
    Return JSON: { incorrectSentence, hint (in Turkish), topic }`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          incorrectSentence: { type: Type.STRING },
          hint: { type: Type.STRING },
          topic: { type: Type.STRING }
        },
        required: ['incorrectSentence', 'hint', 'topic']
      }
    }
  });

  if (!response.text) throw new Error("Failed to generate challenge");
  
  let cleanJson = response.text.trim();
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
  }

  return JSON.parse(cleanJson) as GrammarChallenge;
}

/**
 * GRAMMAR MODE: Evaluates the user's correction of the challenge
 */
export async function evaluateGrammarChallenge(
  incorrectSentence: string, 
  userAttempt: string
): Promise<GrammarChallengeResult> {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Task: Evaluate if the user correctly fixed the grammatical error.
    Original (Incorrect): "${incorrectSentence}"
    User's Correction: "${userAttempt}"
    
    If the user's sentence is grammatically correct and fixes the original error, isCorrect = true.
    If they failed to fix it or introduced new errors, isCorrect = false.
    Provide a clear explanation of the grammar rule and the error source in English.
    Provide friendly feedback to the user.
    
    Return JSON: { isCorrect, correctSentence, explanation, userFeedback }`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isCorrect: { type: Type.BOOLEAN },
          correctSentence: { type: Type.STRING },
          explanation: { type: Type.STRING },
          userFeedback: { type: Type.STRING }
        },
        required: ['isCorrect', 'correctSentence', 'explanation', 'userFeedback']
      }
    }
  });

  let cleanJson = response.text?.trim() || '{}';
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
  }
  return JSON.parse(cleanJson) as GrammarChallengeResult;
}

/**
 * GRAMMAR MODE: Analyzes user's free input for errors
 */
export async function analyzeGrammar(text: string, level: CEFRLevel): Promise<GrammarAnalysisResult> {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Analyze the following English text (Learner Level: ${level}) for grammatical errors.
    Text: "${text}"
    
    Evaluate based on expectations for CEFR Level ${level}.
    If it is perfectly correct, set isCorrect=true, corrected=original.
    If there are errors, set isCorrect=false, provide the corrected version, list the specific errors found, and explain the grammar rules involved.
    
    Return JSON: { original, corrected, isCorrect, explanation, errors: [string] }`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          original: { type: Type.STRING },
          corrected: { type: Type.STRING },
          isCorrect: { type: Type.BOOLEAN },
          explanation: { type: Type.STRING },
          errors: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ['original', 'corrected', 'isCorrect', 'explanation', 'errors']
      }
    }
  });

  let cleanJson = response.text?.trim() || '{}';
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
  }
  return JSON.parse(cleanJson) as GrammarAnalysisResult;
}

/**
 * FLASHCARD MODE: Generates a deck of 10 structured flashcards
 */
export async function generateFlashcardDeck(topic: string, level: CEFRLevel): Promise<Flashcard[]> {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `Generate a list of 10 structured flashcards for English learners at ${level} level.
    Topic: ${topic}.
    
    IMPORTANT INSTRUCTIONS:
    1. 'word' MUST be in ENGLISH.
    2. 'turkishDefinition' MUST be in TURKISH. Make definition SHORT and CONCISE (max 15 words).
    3. 'synonyms' should be 3 English synonyms.
    4. 'contextSentence' should be an English sentence showing how the word is used.
    5. Select DIVERSE and RANDOM vocabulary for this topic, try not to pick the most obvious words every time.
    
    For each card, provide:
    - id: unique string
    - word: the English word/phrase
    - pronunciation: IPA
    - synonyms: array of 3 synonyms
    - turkishDefinition: Turkish meaning
    - contextSentence: A sentence using the word in context (${level} level)
    - type: Part of speech (Noun, Verb, Adjective, etc.)

    Return JSON array of objects.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            word: { type: Type.STRING },
            pronunciation: { type: Type.STRING },
            synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
            turkishDefinition: { type: Type.STRING },
            contextSentence: { type: Type.STRING },
            type: { type: Type.STRING }
          },
          required: ['id', 'word', 'pronunciation', 'synonyms', 'turkishDefinition', 'contextSentence', 'type']
        }
      }
    }
  });

  let cleanJson = response.text?.trim() || '[]';
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
  }
  return JSON.parse(cleanJson) as Flashcard[];
}

/**
 * TEST YOURSELF: Generates content based on mode (Quiz, Reading, Writing, Speaking)
 */
export async function generateTest(mode: ViewMode, level: CEFRLevel): Promise<GeneratedTest> {
  let prompt = '';
  let type: GeneratedTest['type'] = 'quiz';

  switch (mode) {
    case 'quiz_past_tenses':
      prompt = `Generate a grammar quiz with 5 multiple-choice questions about "Past Tenses" (Simple, Continuous, Perfect) for Level ${level}.`;
      type = 'quiz';
      break;
    case 'quiz_present_tenses':
      prompt = `Generate a grammar quiz with 5 multiple-choice questions about "Present Tenses" for Level ${level}.`;
      type = 'quiz';
      break;
    case 'quiz_future_tenses':
      prompt = `Generate a grammar quiz with 5 multiple-choice questions about "Future Tenses" for Level ${level}.`;
      type = 'quiz';
      break;
    case 'quiz_prepositions':
      prompt = `Generate a grammar quiz with 5 multiple-choice questions about "English Prepositions" for Level ${level}.`;
      type = 'quiz';
      break;
    case 'ielts_reading':
      prompt = `Generate an IELTS Reading practice test for Level ${level}.
      1. Create a short reading passage (150-200 words) on an academic or general interest topic.
      2. Generate 3 multiple-choice comprehension questions based on the passage.`;
      type = 'reading';
      break;
    case 'ielts_listening':
      prompt = `Generate an IELTS Listening practice script for Level ${level}.
      1. Create a dialogue script (100 words) between two people.
      2. Generate 3 multiple-choice comprehension questions based on the dialogue.`;
      type = 'listening';
      break;
    case 'ielts_writing':
      prompt = `Generate an IELTS Writing Task 2 topic for Level ${level}.
      Provide a prompt statement for an argumentative essay. Do NOT generate questions, just the prompt title and content (instruction).`;
      type = 'writing';
      break;
    case 'ielts_speaking':
      prompt = `Generate an IELTS Speaking Part 2 Task Card topic for Level ${level}.
      Include the main topic and 3-4 bullet points of what the student should cover.`;
      type = 'speaking';
      break;
    default:
      throw new Error(`Unsupported test mode: ${mode}`);
  }

  const baseSchema = {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      title: { type: Type.STRING },
      content: { type: Type.STRING, description: "Reading passage, Listening script, or Writing/Speaking prompt instruction." },
      questions: {
        type: Type.ARRAY,
        items: {
           type: Type.OBJECT,
           properties: {
             id: { type: Type.NUMBER },
             question: { type: Type.STRING },
             options: { type: Type.ARRAY, items: { type: Type.STRING } },
             correctAnswer: { type: Type.STRING },
             explanation: { type: Type.STRING }
           },
           required: ['id', 'question', 'options', 'correctAnswer', 'explanation']
        }
      }
    },
    required: ['id', 'title', 'content']
  };

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt + " Return JSON strictly matching the schema.",
    config: {
      responseMimeType: 'application/json',
      responseSchema: baseSchema
    }
  });

  if (!response.text) throw new Error("Failed to generate test");

  let cleanJson = response.text.trim();
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```json\s?/, '').replace(/^```\s?/, '').replace(/```$/, '');
  }

  const data = JSON.parse(cleanJson) as GeneratedTest;
  data.type = type; // Ensure type is set correctly from our logic, not just AI prediction
  return data;
}