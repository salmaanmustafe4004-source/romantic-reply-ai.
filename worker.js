export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/reply") {
      if (request.method !== "POST") {
        return Response.json(
          { error: "POST method is required" },
          { status: 405 }
        );
      }

      try {
        if (!env.GEMINI_API_KEY) {
          throw new Error("Gemini API key is missing.");
        }

        const form = await request.formData();
        const file = form.get("screenshot");
        const tone = form.get("tone") || "Romantic";
        const language = form.get("language") || "Somali";

        if (!file || typeof file.arrayBuffer !== "function") {
          return Response.json(
            { error: "Please upload a screenshot." },
            { status: 400 }
          );
        }

        if (!file.type.startsWith("image/")) {
          return Response.json(
            { error: "Please upload a valid image." },
            { status: 400 }
          );
        }

        if (file.size > 5 * 1024 * 1024) {
          return Response.json(
            { error: "Image must be smaller than 5 MB." },
            { status: 400 }
          );
        }

        const bytes = new Uint8Array(await file.arrayBuffer());

        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode(
            ...bytes.subarray(i, i + 8192)
          );
        }

        const base64 = btoa(binary);

        const prompt = `
You are Romantic Reply AI, an expert relationship
message assistant.

Analyze the uploaded screenshot and understand
the latest message that needs a reply.

Generate ONE natural, attractive and meaningful reply.

Selected tone: ${tone}
Selected language: ${language}

Instructions:
- Reply in the selected language.
- Make the reply suitable for the conversation.
- Respect the context and relationship.
- Avoid generic answers.
- Do not explain your answer.
- Return only the message the user can copy.
- Never invent missing conversation details.
`;

        const apiResponse = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY
            },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: file.type,
                      data: base64
                    }
                  }
                ]
              }],
              generationConfig: {
                temperature: 0.8,
                maxOutputTokens: 400
              }
            })
          }
        );

        const result = await apiResponse.json();

        if (!apiResponse.ok) {
          return Response.json(
            {
              error: result.error?.message ||
                "Gemini API request failed."
            },
            { status: 502 }
          );
        }

        const reply = result.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("")
          .trim();

        if (!reply) {
          throw new Error("AI did not generate a reply.");
        }

        return Response.json({ reply });

      } catch (error) {
        return Response.json(
          { error: error.message || "Something went wrong." },
          { status: 500 }
        );
      }
    }

    return env.ASSETS.fetch(request);
  }
};
