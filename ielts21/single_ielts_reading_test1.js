jQuery(document).ready(function($) {

const localAnswers = {
    1: {
        type: 'text',
        correct: 'mining',
        highlight: "made their fortune in coal mining in the Valleys",
        detailed_explanation: "The Davies family acquired their wealth through coal mining investments in Wales.",
        trap: "Look for the industry that made them rich: 'mining' (or 'coal mining')."
    },
    2: {
        type: 'text',
        correct: 'education',
        highlight: "had a strong belief in the power of education to improve lives",
        detailed_explanation: "Their parents believed strongly in the role of education in social improvement.",
        trap: "Identify the abstract noun representing the system of learning: 'education'."
    },
    3: {
        type: 'text',
        correct: 'notes',
        highlight: "writing notes in the margins of their catalogues",
        detailed_explanation: "The sisters wrote notes in the margins of their exhibition and sale catalogues.",
        trap: "Find the plural noun for written remarks: 'notes'."
    },
    4: {
        type: 'text',
        correct: 'journals',
        highlight: "kept detailed journals recording their purchases and impressions",
        detailed_explanation: "They recorded their thoughts and art purchases in detailed journals.",
        trap: "Identify the plural noun for diaries or records: 'journals'."
    },
    5: {
        type: 'text',
        correct: 'Venice',
        highlight: "first encountered Impressionist paintings during a trip to Venice",
        detailed_explanation: "Their first contact with Impressionism occurred during their travel to Venice.",
        trap: "Identify the proper noun of the Italian city: 'Venice'."
    },
    6: {
        type: 'text',
        correct: 'canteen',
        highlight: "established a canteen for workers at the local factory",
        detailed_explanation: "During the war, they set up a canteen to provide food for local factory workers.",
        trap: "Locate the noun representing a food service area: 'canteen'."
    },
    7: {
        type: 'text',
        correct: 'friends',
        highlight: "bequeathed most of their collection to their friends and the public",
        detailed_explanation: "Rather than selling the art, they left it to friends and public museums.",
        trap: "Find the plural noun for close associates: 'friends'."
    },
    8: {
        type: 'radio',
        correct: 'TRUE',
        highlight: "the sisters acquired works by artists who were not yet widely appreciated in Britain",
        detailed_explanation: "The text mentions they purchased Impressionist art before these artists gained mainstream British popularity.",
        trap: "Paraphrase 'not widely appreciated' as 'artists who were relatively unknown'."
    },
    9: {
        type: 'radio',
        correct: 'NOT GIVEN',
        highlight: "",
        detailed_explanation: "The passage notes they traveled to Paris but does not state whether they visited artists' studios directly.",
        trap: "Do not assume studio visits based on art purchases alone."
    },
    10: {
        type: 'radio',
        correct: 'FALSE',
        highlight: "they disagreed on several major purchases, leading to separate collections",
        detailed_explanation: "The passage notes they had disagreements that resulted in distinct collections, contradicting the idea that they always agreed.",
        trap: "Look for the contradiction: 'disagreed' vs 'always agreed'."
    },
    11: {
        type: 'radio',
        correct: 'NOT GIVEN',
        highlight: "",
        detailed_explanation: "The text mentions their philanthropic work but does not say if other family members supported it financially.",
        trap: "Avoid assuming family backing without support in the text."
    },
    12: {
        type: 'radio',
        correct: 'TRUE',
        highlight: "one of the sisters continued to collect art long after the other had stopped",
        detailed_explanation: "The text indicates that Gwendoline stopped active collecting early, whereas Margaret continued for decades.",
        trap: "Compare the timelines of the sisters' collecting activities."
    },
    13: {
        type: 'radio',
        correct: 'TRUE',
        highlight: "their legacy transformed the National Museum of Wales into an internationally significant gallery",
        detailed_explanation: "Their bequest of Impressionist masterpieces elevated the National Museum's global status.",
        trap: "Paraphrase 'transformed ... into internationally significant' as 'greatly enhanced the reputation'."
    },
    14: {
        type: 'radio',
        correct: 'C',
        highlight: "studies show that noise levels in modern offices significantly reduce concentration",
        detailed_explanation: "The text in section B states that ambient noise in open-plan workspaces lowers productivity and concentration, matching C.",
        trap: "Match the paragraph detailing study findings on work environments."
    },
    15: {
        type: 'radio',
        correct: 'B',
        highlight: "evolutionary biologists suggest that early humans relied on quiet periods for survival",
        detailed_explanation: "The evolutionary necessity of silence for detecting predators is discussed, matching B.",
        trap: "Relate 'survival' and 'predators' to evolutionary history."
    },
    16: {
        type: 'radio',
        correct: 'A',
        highlight: "the definition of silence has changed from an absence of sound to a state of mental calm",
        detailed_explanation: "Paragraph A outlines the shifting conceptual definition of silence over history, matching A.",
        trap: "Look for shifts in historical definitions."
    },
    17: {
        type: 'radio',
        correct: 'G',
        highlight: "recommending simple daily practices to incorporate silence into busy routines",
        detailed_explanation: "The final section suggests practical ways individuals can find quiet time in modern lives, matching G.",
        trap: "Look for actionable daily advice."
    },
    18: {
        type: 'text',
        correct: 'breath',
        highlight: "focusing on the sound of one's own breath",
        detailed_explanation: "The text suggests simple meditation focusing on the sound of breathing.",
        trap: "Use the exact word from the text: 'breath'."
    },
    19: {
        type: 'text',
        correct: 'questionnaire',
        highlight: "completed a detailed questionnaire about their stress levels",
        detailed_explanation: "Participants in the study filled out a questionnaire regarding their stress and quiet-time habits.",
        trap: "Find the singular noun for a survey sheet: 'questionnaire'."
    },
    20: {
        type: 'text',
        correct: 'wellbeing',
        highlight: "reported a significant improvement in overall wellbeing",
        detailed_explanation: "Those who practiced regular silence reported improvements in their mental wellbeing.",
        trap: "Look for the noun meaning general health and happiness: 'wellbeing'."
    },
    21: {
        type: 'text',
        correct: 'depression',
        highlight: "with notable reductions in symptoms of depression and anxiety",
        detailed_explanation: "The study observed decreased symptoms of depression and anxiety among the quiet group.",
        trap: "Identify the psychological condition: 'depression'."
    },
    22: {
        type: 'radio',
        correct: 'C',
        highlight: "Dr. Arline Bronzaft found that train noise affected children's reading scores",
        detailed_explanation: "Bronzaft's study showed school children on the noisy side of a building lagged in reading development.",
        trap: "Match Bronzaft with the school/train reading score study: C."
    },
    23: {
        type: 'radio',
        correct: 'A',
        highlight: "Florence Nightingale wrote that unnecessary noise is the most cruel absence of care",
        detailed_explanation: "Nightingale emphasized quietness as essential for hospital patient recovery.",
        trap: "Match Nightingale with patient care and noise: A."
    },
    24: {
        type: 'radio',
        correct: 'B',
        highlight: "Bernie Krause argues that natural soundscapes are being drowned out by human noise",
        detailed_explanation: "Krause studies biophony and notes that anthropogenic noise disrupts natural ecosystems.",
        trap: "Associate Krause with natural soundscapes: B."
    },
    25: {
        type: 'radio',
        correct: 'D',
        highlight: "Professor Gary Evans discovered that noise increases cortisol levels in children",
        detailed_explanation: "Evans' research linked chronic noise near airports to elevated stress hormones in youngsters.",
        trap: "Match Evans with stress hormones (cortisol) in children: D."
    },
    26: {
        type: 'radio',
        correct: 'C',
        highlight: "Bronzaft's work eventually led to city noise-control regulations",
        detailed_explanation: "Her studies influenced public policy and urban noise abatement policies.",
        trap: "Look for policy changes resulting from the research."
    },
    27: {
        type: 'radio',
        correct: 'B',
        highlight: "beet sugar production in Europe was subsidized to compete with colonial cane sugar",
        detailed_explanation: "Paragraph 1 mentions how governments subsidized beet sugar, making it highly competitive internationally against cane sugar.",
        trap: "subsidy makes beet sugar 'internationally competitive' (B)."
    },
    28: {
        type: 'radio',
        correct: 'A',
        highlight: "the British market was flooded with cheap sugar, transforming the working-class diet",
        detailed_explanation: "The reviewer highlights how cheap imports radically changed the eating habits of working-class families in Britain.",
        trap: "Dietary transformation relates to working-class diets: A."
    },
    29: {
        type: 'radio',
        correct: 'C',
        highlight: "sugar cultivation was inherently tied to brutal slave labor regimes",
        detailed_explanation: "The book describes how the growth of the sugar industry drove the expansion of the transatlantic slave trade.",
        trap: "Brutality and enslavement match labor regimes: C."
    },
    30: {
        type: 'radio',
        correct: 'A',
        highlight: "modern health problems are the direct legacy of historical sugar consumption patterns",
        detailed_explanation: "The reviewer agrees with Bosma that modern obesity epidemics have roots in industrial sugar marketing.",
        trap: "Obesity and diabetes are modern health issues: A."
    },
    31: {
        type: 'dnd',
        correct: 'H',
        text: 'subsidized production',
        highlight: "state-funded support for beet farmers in continental Europe",
        detailed_explanation: "State-funded support equates to subsidized production (H).",
        trap: " subsidies are state-funded."
    },
    32: {
        type: 'dnd',
        correct: 'E',
        text: 'forced labor',
        highlight: "enslaved African populations working under whip on plantations",
        detailed_explanation: "Enslaved workers represent forced labor (E).",
        trap: "Slavery is forced labor."
    },
    33: {
        type: 'dnd',
        correct: 'I',
        text: 'dietary changes',
        highlight: "incorporation of sugar into daily tea and jam by the poor",
        detailed_explanation: "Adding sugar to tea/jam by the poor represents dietary changes (I).",
        trap: "Changes in food/drink habits are dietary changes."
    },
    34: {
        type: 'dnd',
        correct: 'A',
        text: 'health crisis',
        highlight: "rising rates of diabetes and metabolic syndrome",
        detailed_explanation: "Diabetes and metabolic syndrome are aspects of a health crisis (A).",
        trap: "Diseases constitute a health crisis."
    },
    35: {
        type: 'dnd',
        correct: 'G',
        text: 'economic dominance',
        highlight: "huge corporate cartels controlling global distribution",
        detailed_explanation: "Corporate control of distribution matches economic dominance (G).",
        trap: "Cartels represent economic dominance."
    },
    36: {
        type: 'dnd',
        correct: 'C',
        text: 'consumer demand',
        highlight: "an insatiable appetite for sweet foods among urban populations",
        detailed_explanation: "An appetite for sweet foods is consumer demand (C).",
        trap: "Appetite represents demand."
    },
    37: {
        type: 'radio',
        correct: 'YES',
        highlight: "industrial refining made sugar cheap and widely available to all classes",
        detailed_explanation: "The author notes that sugar became available in massive quantities due to industrial refining processes.",
        trap: "Paraphrase 'industrial refining' as 'agricultural/industrial developments'."
    },
    38: {
        type: 'radio',
        correct: 'NOT GIVEN',
        highlight: "",
        detailed_explanation: "The text discusses how sugar was consumed, but it does not specify whether early advertisers marketed it as a luxury product.",
        trap: "Marketing strategies of early advertisers are not detailed."
    },
    39: {
        type: 'radio',
        correct: 'NO',
        highlight: "the introduction of high-fructose corn syrup has had disastrous health consequences",
        detailed_explanation: "The text portrays the invention of high-fructose corn syrup negatively due to its health effects, contradicting the statement that it was positive.",
        trap: "Look for the contradiction: 'disastrous' vs 'positive'."
    },
    40: {
        type: 'radio',
        correct: 'YES',
        highlight: "corn syrup is now ubiquitous in processed foods and carbonated drinks",
        detailed_explanation: "The text supports the statement by explaining that high-fructose corn syrup is present in a huge variety of processed items.",
        trap: "Translate 'ubiquitous' as 'an ingredient in many'."
    }
};


    // Explanations already cached server-side arrive with the grading response, keyed by answer-input
    // id, so "Explain more" can open without its own request. Filled in the results loop below.
    var bundledExplanations = {};
    var bundledTraps = {};

    $('.ielts-test-locked-overlay').on('click', function(e) {
        e.preventDefault();
        $('.payment-popup-container').css('display', 'flex');
    });

    // Locked "Practice this section only" (premium feature, not a free-taster test): open the upgrade popup.
    $('.ielts-reading-practice-section-button.locked').on('click', function(e) {
        e.preventDefault();
        $('.payment-popup-container').css('display', 'flex');
    });

    let currentPart = 1;
    let currentQuestion = 1;
    let learnerResults = null;
    let testSubmitting = false; // true while a test submission AJAX is in flight

    
    $('#ielts-reading-test-form').on('submit', function(e) {
        e.preventDefault();
        if (confirm('Are you sure you want to submit your answers?')) {
            stopTimer();
            stopSkimming();
            $(".spinner-overlay").css('display', 'flex').find('strong').text('Evaluating your answers...');
            
            setTimeout(function() {
                $(".spinner-overlay").css('display', 'none');
                
                // Grade answers locally
                let correctCount = 0;
                const results = [];
                
                for (let i = 1; i <= 40; i++) {
                    const qData = localAnswers[i];
                    const inputEl = $('#ielts-reading-question-number-' + i).closest('.ielts-reading-question-item').find('[name^="ielts_reading_answer_"]');
                    const userAnswers = getUserAnswers(inputEl);
                    const userAnswer = userAnswers.join(', ').trim();
                    
                    let isCorrect = false;
                    let correctVal = qData.correct;
                    
                    if (qData.type === 'text') {
                        let cleanedUser = userAnswer.toLowerCase().trim().replace(/\s+/g, ' ');
                        let cleanedCorrect = correctVal.toLowerCase().trim().replace(/\s+/g, ' ');
                        isCorrect = (cleanedUser === cleanedCorrect);
                        if (qData.correct_alt) {
                            let cleanedAlt = qData.correct_alt.toLowerCase().trim().replace(/\s+/g, ' ');
                            isCorrect = isCorrect || (cleanedUser === cleanedAlt);
                        }
                    } else {
                        // radio, dnd, etc.
                        isCorrect = (userAnswer.toUpperCase() === correctVal.toUpperCase());
                    }
                    
                    if (isCorrect) correctCount++;
                    
                    results.push({
                        your_answer: userAnswer || '—',
                        correct_answer: correctVal,
                        is_correct: isCorrect,
                        explanation: qData.highlight || '',
                        detailed_explanation: qData.detailed_explanation || '',
                        traps: qData.trap ? { '__general__': qData.trap } : null
                    });
                }
                
                learnerResults = {
                    correct_answer_count: correctCount,
                    results: results
                };
                
                // Populate the table with the results
                const proportionCorrect = correctCount / results.length * 1.0;
                const rawScore = proportionCorrect * 40;
                const roundedIeltsScore = convertRawScoreToBandScore(rawScore, $('#category_type').val());
                
                $('.ielts-reading-band-score').text('Band Score: ' + roundedIeltsScore);
                
                // Set color based on score
                if(roundedIeltsScore >= 8) $('.ielts-reading-band-score').css('color','darkgreen');
                else if(roundedIeltsScore >= 7) $('.ielts-reading-band-score').css('color','orangered');
                else if(roundedIeltsScore >= 6) $('.ielts-reading-band-score').css('color','darkorange');
                else if(roundedIeltsScore >= 5) $('.ielts-reading-band-score').css('color','mediumblue');
                else $('.ielts-reading-band-score').css('color','darkred');
                
                // Clear and set result for overlay
                $('.ielts-reading-result-info').html('');
                $('.ielts-reading-result-info').append($('.ielts-reading-band-score').clone());
                $('.ielts-reading-result-info').append('<h3>'+ correctCount + '/' + results.length + '</h3>');
                $('.ielts-reading-result-info').append($('.ielts-reading-timer').clone());
                
                // Highlight explanations in passage
                const transcriptElements = $('.ielts-reading-transcript').toArray();
                $('.ielts-reading-transcript').addClass('current');
                
                const explanationIgnoredPunctuation = [
                    "'", "\u2018", "\u2019", "\u201A", "\u201B", "\u2032", "\u0060",
                    '"', "\u201C", "\u201D", "\u201E", "\u201F", "\u2033",
                    "-", "\u2013", "\u2014", "\u2012", "\u2010",
                    ".", ",", ":", ";", "!", "?", "\u2026",
                    "(", ")", "[", "]", "{", "}",
                    "_", "+", "=", "/", "\\", "*", " ", "$", "^", "|",
                    "\n", "\r", "\t", "\u00A0", "\u200B", "\u200C", "\u200D", "\u2028", "\u2029"
                ];
                const explanationIgnoredPunctuationRegex = new RegExp('[' + explanationIgnoredPunctuation.map(c => c.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')).join('') + ']', 'g');
                
                let markInstances = [];
                if(typeof Mark !== 'undefined') {   
                    transcriptElements.forEach(transcriptElement => {
                        markInstances.push(new Mark(transcriptElement));
                    });
                }
                
                let explanationNumberElements = [];
                bundledExplanations = {};
                bundledTraps = {};
                
                let tableRows = '';
                
                for (let i = 0; i < results.length; i++) {
                    const result = results[i];
                    const rowClass = result.is_correct ? 'correct-ielts-reading-answer' : 'incorrect-ielts-reading-answer';
                    tableRows += `<tr class="${rowClass}">`;
                    tableRows += '<td>' + (i + 1) + '</td>';
                    tableRows += '<td>' + result.your_answer + '</td>';
                    tableRows += '<td>' + result.correct_answer + '</td>';
                    tableRows += '</tr>';
                    
                    let readingQuestionNumberElement = $('#ielts-reading-question-number-' + (i+1));
                    if (result.detailed_explanation) {
                        const bundledAnswerEl = readingQuestionNumberElement.closest('.ielts-reading-question-item').find('[id^="ielts_reading_answer_"]')[0];
                        if (bundledAnswerEl) bundledExplanations[bundledAnswerEl.id] = result.detailed_explanation;
                    }
                    if (result.traps) {
                        const bundledTrapEl = readingQuestionNumberElement.closest('.ielts-reading-question-item').find('[id^="ielts_reading_answer_"]')[0];
                        if (bundledTrapEl) bundledTraps[bundledTrapEl.id] = result.traps;
                    }
                    
                    readingQuestionNumberElement.removeClass('correct incorrect');
                    // Remove any existing check/x marks before adding new ones
                    readingQuestionNumberElement.siblings('span').filter(function() {
                        return $(this).find('.fa-check, .fa-xmark').length > 0;
                    }).remove();
                    
                    if(result.is_correct) {
                        readingQuestionNumberElement.addClass('correct');
                        readingQuestionNumberElement.after('<span style="color: green"> <i class="fa-solid fa-check"></i></span>');
                        $('.ielts-reading-question-palette .ielts-reading-palette-item[data-question-number="' + (i+1) + '"] a').addClass('correct');
                    } else {
                        readingQuestionNumberElement.addClass('incorrect');
                        readingQuestionNumberElement.after('<span style="color: darkred"> <i class="fa-solid fa-xmark"></i></span>');
                        $('.ielts-reading-question-palette .ielts-reading-palette-item[data-question-number="' + (i+1) + '"] a').addClass('incorrect');
                    }
                    
                    // Remove old correct-answer-info if retaking/re-submitting
                    readingQuestionNumberElement.closest('.ielts-reading-question-item').find('.correct-answer-info').remove();
                    
                    const correctAnswerInfo = '<span class="correct-answer-info"> Answer: '+result.correct_answer+' <span class="explain-answer-button">Explain more <i class="fa-solid fa-caret-right"></i></span> <span class="trap-answer-button">What&#39;s the trap? <i class="fa-solid fa-lightbulb"></i></span></span>';
                    
                    if(readingQuestionNumberElement.siblings('input').length > 0) {
                        readingQuestionNumberElement.siblings('input').after(correctAnswerInfo);
                    } else {
                        let selectAnswerElements = readingQuestionNumberElement.closest('.ielts-reading-question-item').find('select, input[type="text"]');
                        if(selectAnswerElements.length > 0) {
                            selectAnswerElements.after(correctAnswerInfo);
                        } else {
                            if(readingQuestionNumberElement.siblings('#ielts-reading-question-number-'+(i+2)).length == 0) {
                                readingQuestionNumberElement.siblings('span:last').after(correctAnswerInfo);
                            }
                        }
                    }
                    
                    // highlight matching passage text
                    if (result.explanation) {
                        const explanations = result.explanation.split("\n");
                        const isLastInGroup = readingQuestionNumberElement.siblings('#ielts-reading-question-number-' + (i + 2)).length === 0;
                        if (isLastInGroup) {
                            let groupSize = 1;
                            while (readingQuestionNumberElement.siblings('#ielts-reading-question-number-' + (i + 1 - groupSize)).length > 0) {
                                groupSize++;
                            }
                            
                            if(markInstances.length > 0) {
                                let j = getPartNumberFromQuestionNumber(i + 1) - 1;
                                let markInstance = markInstances[j];
                                for (let k = 0; k < explanations.length; k++) {
                                    let explanation = explanations[k].trim();
                                    let strippedExplanation = explanation.replace(explanationIgnoredPunctuationRegex, '').trim();
                                    if (strippedExplanation.length > 3 && markInstance) {
                                        let lastMarkElement = null;
                                        markInstance.mark(strippedExplanation, {
                                            className: 'explanation-highlight',
                                            separateWordSearch: false,
                                            acrossElements: true,
                                            diacritics: true,
                                            ignorePunctuation: explanationIgnoredPunctuation,
                                            each: function(markElement) {
                                                lastMarkElement = markElement;
                                            },
                                            done: function(numberOfMarks) {
                                                if (lastMarkElement) {
                                                    for (let z = 0; z < groupSize; z++) {
                                                        const explanationNumberElement = document.createElement('span');
                                                        explanationNumberElement.id = 'ielts-reading-explanation-number-' + (i + 1 - z) + '-' + k;
                                                        explanationNumberElement.className = 'ielts-reading-explanation-number';
                                                        explanationNumberElement.innerText = i + 1 - z;
                                                        explanationNumberElements.push({markElement: lastMarkElement, explanationNumberElement: explanationNumberElement});
                                                    }
                                                }
                                            }
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
                
                explanationNumberElements.forEach(element => {
                    element.markElement.parentElement.insertBefore(element.explanationNumberElement, element.markElement.nextSibling);
                });
                
                $('.ielts-reading-result-table-body').html(tableRows);
                $('.ielts-reading-result-overlay').addClass('completed');
                
                displayCurrentPart(1);
                
                let submitButton = $('#ielts-reading-test-submit-button');
                submitButton.prop('disabled', false).text('Retake Test');
                submitButton.off('click');
                submitButton.on('click', function(e) {
                    e.preventDefault();
                    if (confirm('Are you sure you want to retake this test?')) {
                        location.reload();
                    }
                });
                
                let reviewButtons = $('#ielts-reading-test-review-button');
                reviewButtons.prop('disabled', false).html('<i class="fa-solid fa-list-check"></i>');
                reviewButtons.off('click');
                reviewButtons.on('click', function(e) {
                    e.preventDefault();
                    $('.ielts-reading-result-overlay').addClass('completed');
                });
            }, 1000);
        }
    });

    function saveLearnerServerProgress() {
        // Mocked out locally
    }

    // Keep the function declaration start here so the rest of the file matches
    function convertRawScoreToBandScore(rawScore, testType) {
        if(testType.includes('academic')) {
            if (rawScore >= 39) return 9;
            else if (rawScore >= 37) return 8.5;
            else if (rawScore >= 35) return 8;
            else if (rawScore >= 33) return 7.5;
            else if (rawScore >= 30) return 7;
            else if (rawScore >= 27) return 6.5;
            else if (rawScore >= 23) return 6;
            else if (rawScore >= 19) return 5.5;
            else if (rawScore >= 15) return 5;
            else if (rawScore >= 13) return 4.5;
            else if (rawScore >= 10) return 4;
            else if (rawScore >= 8) return 3.5;
            else if (rawScore >= 6) return 3;
            else if (rawScore >= 4) return 2.5;
            else if (rawScore >= 2) return 2;
            else return 1;
        }
        else {
            if (rawScore >= 40) return 9;
            else if (rawScore >= 39) return 8.5;
            else if (rawScore >= 37) return 8;
            else if (rawScore >= 36) return 7.5;
            else if (rawScore >= 34) return 7;
            else if (rawScore >= 32) return 6.5;
            else if (rawScore >= 30) return 6;
            else if (rawScore >= 27) return 5.5;
            else if (rawScore >= 23) return 5;
            else if (rawScore >= 19) return 4.5;
            else if (rawScore >= 15) return 4;
            else if (rawScore >= 12) return 3.5;
            else if (rawScore >= 9) return 3;
            else if (rawScore >= 7) return 2.5;
            else if (rawScore >= 5) return 2;
            else if (rawScore >= 3) return 1.5;
            else return 1;
        }
    }

    $('body').append('<div class="answer-detailed-explanation-popup"><div class="notice">Note: The following explanation is auto-generated and might not be entirely accurate.</div><div class="detailed-explanation"></div></div>');

    $('body').append('<div class="answer-trap-popup"><div class="notice">Note: The following is auto-generated and might not be entirely accurate.</div><div class="trap-content"></div></div>');

    
    $(document).on('click', '.explain-answer-button', function(e) {
        e.preventDefault();
        var explainButton = $(this);
        var detailedExplanation = explainButton.data('detailedExplanation');
        
        if (!detailedExplanation) {
            var bundledAnswerId = explainButton.closest('.ielts-reading-question-item').find('[id^="ielts_reading_answer_"]')[0];
            if (bundledAnswerId && bundledExplanations[bundledAnswerId.id]) {
                var bundledParagraphs = bundledExplanations[bundledAnswerId.id].split("\n");
                if (bundledParagraphs[0] !== undefined) bundledParagraphs[0] = "<strong>" + bundledParagraphs[0] + "</strong>";
                if (bundledParagraphs[2] !== undefined) bundledParagraphs[2] = "<strong>" + bundledParagraphs[2] + "</strong>";
                if (bundledParagraphs[4] !== undefined) bundledParagraphs[4] = "<strong>" + bundledParagraphs[4] + "</strong>";
                detailedExplanation = bundledParagraphs.join("<br><br>");
                explainButton.data('detailedExplanation', detailedExplanation);
            } else {
                detailedExplanation = "Explanation is not loaded.";
            }
        }
        
        var answerId = explainButton.closest('.ielts-reading-question-item').find('[id^="ielts_reading_answer_"]')[0].id;
        var popup = $('.answer-detailed-explanation-popup');
        
        if(popup.is(":visible") && popup.data('lastClickedExplainButton') == answerId) {
            popup.hide();
        } else {
            popup.data('lastClickedExplainButton', answerId);
            popup.find('.detailed-explanation').html(detailedExplanation);
            var elementOffset = explainButton.offset();
            popup.css({ 'top': elementOffset.top + 30 });
            popup.show();
        }
    });

    $(document).on('mousedown', function (e) {
        if (!$(e.target).closest('.answer-detailed-explanation-popup, .explain-answer-button').length) {
            $('.answer-detailed-explanation-popup').hide();
        }
    });
    ;

    // "What's the trap?" — sibling of "Explain more": sends the learner's own answer to the
    // server, which diagnoses the trap (why their answer was wrong, or the trap they dodged),
    // then shows it in a floating popup under the button.
    
    $(document).on('click', '.trap-answer-button', function(e) {
        e.preventDefault();
        var trapButton = $(this);
        var trapContent = trapButton.data('trapContent');
        var $item = trapButton.closest('.ielts-reading-question-item');
        var $answerInput = $item.find('[id^="ielts_reading_answer_"]').first();
        var answerId = $answerInput[0].id;
        
        if (!trapContent && bundledTraps[answerId]) {
            var questionTraps = bundledTraps[answerId];
            var yourAnswer = getUserAnswers($answerInput).join(', ');
            var isCorrect = $item.find('.ielts-reading-question-number').first().hasClass('correct');
            var trapKeyAnswer = yourAnswer.toLowerCase().replace(/\s+/g, '');
            var trapKey = trapKeyAnswer + '::' + (isCorrect ? '1' : '0');
            var bundledTrapText = questionTraps[trapKey] || questionTraps['__general__'];
            
            if (bundledTrapText) {
                var bundledTrapParagraphs = bundledTrapText.split("\n");
                if (bundledTrapParagraphs[0] !== undefined) bundledTrapParagraphs[0] = "<strong>" + bundledTrapParagraphs[0] + "</strong>";
                if (bundledTrapParagraphs[2] !== undefined) bundledTrapParagraphs[2] = "<strong>" + bundledTrapParagraphs[2] + "</strong>";
                trapContent = bundledTrapParagraphs.join("<br><br>");
                trapButton.data('trapContent', trapContent);
            } else {
                trapContent = "No trap analysis available for this answer.";
            }
        }
        
        var popup = $('.answer-trap-popup');
        
        if(popup.is(":visible") && popup.data('lastClickedTrapButton') == answerId) {
            popup.hide();
        } else {
            popup.data('lastClickedTrapButton', answerId);
            popup.find('.trap-content').html(trapContent || "No trap analysis loaded.");
            var elementOffset = trapButton.offset();
            popup.css({ 'top': elementOffset.top + 30 });
            popup.show();
        }
    });

    $(document).on('mousedown', function (e) {
        if (!$(e.target).closest('.answer-trap-popup, .trap-answer-button').length) {
            $('.answer-trap-popup').hide();
        }
    });
    ;

    $('#ielts-reading-dropdown-button').on('click', function(e) {
        e.preventDefault();
        $('.ielts-reading-dropdown-content').toggle();
    });

    $(document).on('mousedown', function(e) {
        if (!$(e.target).closest('#ielts-reading-dropdown-button, .ielts-reading-dropdown-content').length) {
            $('.ielts-reading-dropdown-content').hide();
        }
    });

    $('#ielts-reading-test-submit-button').on('click', function(e) {
        e.preventDefault();
        $('#ielts-reading-test-form').submit();
    });
    
    $('#ielts-reading-next-question-button').on('click', function(e) {
        e.preventDefault();
        const nextPart = currentPart + 1;
        $('#ielts-reading-palette-section-'+ nextPart).click();
    });

    $('#ielts-reading-previous-question-button').on('click', function(e) {
        e.preventDefault();
        const previousPart = currentPart - 1;
        $('#ielts-reading-palette-section-'+ previousPart).click();
    });

    function getPartNumberFromQuestionNumber(questionNumber)
    {
        var $el = $('#ielts-reading-question-number-' + questionNumber);
        var part = parseInt($el.closest('.ielts-reading-question-section').data('part-number'));
        if (isNaN(part)) {
            // Element may be in a transcript (e.g. heading drop zone) — read from data attribute
            part = parseInt($el.closest('[id^="ielts-reading-transcript-"]').data('part-number'));
        }
        return part;
    }

    function displayCurrentPart(questionNumber)
    {
        if($('#ielts-reading-question-number-' + questionNumber).length == 0)
        {
            console.log('not exist');
            return;
        }

        currentQuestion = parseInt(questionNumber);

        let oldPart = currentPart;
        currentPart = getPartNumberFromQuestionNumber(currentQuestion);

        $('.ielts-reading-transcript').removeClass('current');
        $('#ielts-reading-transcript-'+ currentPart).addClass('current');

        $('.ielts-reading-question-section').removeClass('current');
        $('#ielts-reading-question-section-'+ currentPart).addClass('current');

        $('.ielts-reading-part-announcement').removeClass('current');
        $('#ielts-reading-part-announcement-'+ currentPart).addClass('current');

        $('.ielts-reading-palette-section').removeClass('current');
        $('#ielts-reading-palette-section-'+ currentPart).addClass('current');

        if($('#ielts-reading-palette-section-'+ (currentPart - 1)).length == 0) {
            $('#ielts-reading-previous-question-button').prop('disabled', true);
        }
        else {
            $('#ielts-reading-previous-question-button').prop('disabled', false);
        }

        if($('#ielts-reading-palette-section-'+ (currentPart + 1)).length == 0) {
            $('#ielts-reading-next-question-button').prop('disabled', true);
        }
        else {
            $('#ielts-reading-next-question-button').prop('disabled', false);
        }

        if(oldPart != currentPart)
        {
            $('.ielts-reading-test-transcripts').scrollTop(0);
            $('.ielts-reading-question-container').scrollTop(0);
        }

        hideHighlightPopup();
    }

    let isResizing = false;
    let resizeHandleStartX;
    let originalArticleWidth;

    function getResizeClientX(e) {
        if (e.type.startsWith('touch')) {
            var touches = e.originalEvent.touches.length ? e.originalEvent.touches : e.originalEvent.changedTouches;
            return touches[0].clientX;
        }
        return e.clientX;
    }

    $('.ielts-reading-resize-handle').on('mousedown touchstart', function (e) {
        e.preventDefault();
        isResizing = true;
        resizeHandleStartX = getResizeClientX(e);
        originalArticleWidth = $('.ielts-reading-test-transcripts').outerWidth();
    });

    $(window).on('mousemove touchmove', function (e) {
        if (!isResizing) return;
        const delta = getResizeClientX(e) - resizeHandleStartX;
        const newWidth = originalArticleWidth + delta;
        const maxWidth = 0.99 * $(window).width(); // Calculate 99% of the viewport width
        const limitedNewWidth = Math.min(newWidth, maxWidth); // Limit the new width to the maximum allowed width
        $('.ielts-reading-page-content').css('grid-template-columns', `${limitedNewWidth}px 10px auto`);
    });

    $(window).on('mouseup touchend touchcancel', function () {
        isResizing = false;
    });

    $('#ielts-reading-test-review-button').on('click', function(e) {
        e.preventDefault();
        $('.ielts-reading-preview-overlay').addClass('completed');
    });

    $('#ielts-reading-result-close-button').on('click', function(e) {
        e.preventDefault();
        $('.ielts-reading-result-overlay').removeClass('completed');
    });

    $('#ielts-reading-preview-close-button').on('click', function(e) {
        e.preventDefault();
        $('.ielts-reading-preview-overlay').removeClass('completed');
    });

    $('.ielts-reading-premium-cta-close').on('click', function(e) {
        e.preventDefault();
        $(this).closest('.ielts-reading-premium-cta, .ielts-reading-premium-cta-promo').hide();
    });

    // Listen for changes to the user answer inputs
    $('input[name^="ielts_reading_answer_"], select[name^="ielts_reading_answer_"]').on('change', function() {
        //this is for input type like form_completion, sentence_completion
        let questionNumbers = [$(this).siblings('.ielts-reading-question-number').text()];

        //this is for other types like checkboxes, radio buttons
        if(!questionNumbers[0])
        {
            questionNumbers = $(this).closest('.ielts-reading-question-item').find('.ielts-reading-question-number').map(function() {
                return $(this).text();
            }).get();
        }

        let userAnswers = getUserAnswers($(this));

        for (let i = 0; i < questionNumbers.length; i++)
        {
            let questionNumber = questionNumbers[i];
            let userAnswer = userAnswers[i];
            // Update the user answer in the Question Palette
            //$('.ielts-reading-question-palette .ielts-reading-palette-item[data-question-number="' + questionNumber + '"] .ielts-reading-user-answer').text(userAnswer);
            if (userAnswer !== '' && userAnswer !== undefined) {
                $('.ielts-reading-question-palette .ielts-reading-palette-item[data-question-number="' + questionNumber + '"] a').addClass('completed');
            } else {
                $('.ielts-reading-question-palette .ielts-reading-palette-item[data-question-number="' + questionNumber + '"] a').removeClass('completed');
            }

            //Update user answer in preview. We also need it for easy access to user progress for local storage
            $('.ielts-reading-preview-table-body .ielts-reading-preview-item[data-question-number="' + questionNumber + '"] .ielts-reading-user-answer').text(userAnswer !== undefined?userAnswer:'');
        }

        //only save if we are not loading server progress and if the user has not finished the test
        if(!loadLearnerServerProgress && !learnerResults) {
            debouncedSaveLearnerLocalProgress();
        }
    });

    function getUserAnswers(answerElement)
    {
        let userAnswers = [];
        if (answerElement.is('input[type="radio"]')) {
            let parent = answerElement.closest('.ielts-reading-question-item');
            userAnswers = parent.find('input[type="radio"]:checked').map(function() {
                return $(this).val();
            }).get();
        } else if (answerElement.is('input[type="checkbox"]')) {
            let parent = answerElement.closest('.ielts-reading-question-item');
            userAnswers = parent.find('input[type="checkbox"]:checked').map(function() {
                return $(this).val();
            }).get();
        } else if (answerElement.is('select')) {
            userAnswers = [answerElement.find('option:selected').val()];
        } else { // input[type="text"]
            userAnswers = [answerElement.val()];
        }

        return userAnswers;
    }

    // Set up event listeners for checkboxes with data-limit attribute
    $('input[type="checkbox"][data-limit]').on('change', function() {
        // Get the limit value and the name attribute of the clicked checkbox
        var limit = parseInt($(this).data('limit'));
        var name = $(this).attr('name');

        // Find all checked checkboxes with the same name attribute
        var checkedCheckboxes = $('input[name="' + name + '"]:checked');

        // Find all unchecked checkboxes with the same name attribute
        var uncheckedCheckboxes = $('input[name="' + name + '"]:not(:checked)');

        // If the number of checked checkboxes reaches the limit, disable all unchecked checkboxes
        if (checkedCheckboxes.length >= limit) {
            uncheckedCheckboxes.prop('disabled', true);
        } else {
            // Enable all unchecked checkboxes if the limit hasn't been reached
            uncheckedCheckboxes.prop('disabled', false);
        }
    });

    $(document).on('click', '.ielts-reading-palette-section', function (e) {
        if ($(e.target).is('a')) {
            return;
        }
        const questionNumber = $(this).find('a[href^="?question="]:first').text().trim();
        if (questionNumber) {
            displayCurrentPart(questionNumber);
            scrollToCurrentQuestionAndHighlight();
        }
    });

    $('a[href^="?question="], .ielts-reading-question-number').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();

        //display currentPart first
        // Get question number from the anchor tag's text
        const questionNumber = $(this).text().trim();
        displayCurrentPart(questionNumber);

        scrollToCurrentQuestionAndHighlight();
    });

    const explanationExcerptIndexMap = {};

    function scrollToCurrentQuestionAndHighlight()
    {
        scrollTo($('#ielts-reading-question-number-' + currentQuestion), $('.ielts-reading-question-container'));

        // Find the first question in the group so all questions in a two_choices/three_choices/four_choices/five_choices
        // group share the same cycle state and excerpt elements
        const currentEl = $('#ielts-reading-question-number-' + currentQuestion);
        let groupStartQuestion = parseInt(currentQuestion);
        while (currentEl.siblings('#ielts-reading-question-number-' + (groupStartQuestion - 1)).length > 0) {
            groupStartQuestion--;
        }

        // Collect all excerpt elements using the group's first question number
        const excerptElements = $(`[id^="ielts-reading-explanation-number-${groupStartQuestion}-"]`).toArray().map(el => $(el));

        if (excerptElements.length === 0) return;

        // Cycle through excerpts on repeated clicks, shared across all questions in the group
        const currentIndex = explanationExcerptIndexMap[groupStartQuestion] || 0;
        const scrollTarget = $(`#ielts-reading-explanation-number-${currentQuestion}-${currentIndex}`).length > 0
            ? $(`#ielts-reading-explanation-number-${currentQuestion}-${currentIndex}`)
            : excerptElements[currentIndex];
        scrollTo(scrollTarget, $('.ielts-reading-test-transcripts'));
        explanationExcerptIndexMap[groupStartQuestion] = (currentIndex + 1) % excerptElements.length;
    }

    function scrollTo(targetElement, container, highlightTarget = true)
    {
        if(!targetElement || targetElement.length == 0 || !container || container.length == 0) return;

        const topMargin = 100;
    
        // Calculate the relative position to the container using getBoundingClientRect()
        const targetRect = targetElement[0].getBoundingClientRect();
        const containerRect = container[0].getBoundingClientRect();
        let scrollTopPosition = container.scrollTop() + targetRect.top - containerRect.top - topMargin;
        //a hacky way to signify that if it's near the top, scroll all the way up
        if(scrollTopPosition < 50) scrollTopPosition = 0;
        
        container.animate(
            {
                scrollTop: scrollTopPosition,
            },
            500 // Animation duration in milliseconds
        );
        
        if(highlightTarget)
        {
            // Highlight the question number
            targetElement.css('transition', 'background-color 0.5s ease-in-out, transform 0.5s ease-in-out')
            .css('background-color', 'darkorange')
            .css('transform', 'scale(1.2)');
        
            // Remove the highlight effect after a short delay
            setTimeout(function () {
                targetElement.css('background-color', '');
                targetElement.css('transform', 'scale(1)');
            }, 1000); // Delay in milliseconds
        }
    }


    //---- TIMER ----//
    let seconds = 0;
    let minutes = 0;
    let hours = 0;
    let timerInterval;
    let submitReminderShown = false;
    let ieltsreadingTimer = $(".ielts-reading-timer strong");

    // Show a one-time reminder when the clock reaches 60 minutes. Users can
    // submit right away or dismiss it and keep working.
    function showSubmitReminderPopup() {
        submitReminderShown = true;
        if ($('.ielts-submit-reminder-overlay').length) return;
        // Pause the clock while the reminder is on screen.
        stopTimer();
        var popup = $(
            '<div class="ielts-submit-reminder-overlay">' +
                '<div class="ielts-submit-reminder-popup">' +
                    '<div class="ielts-submit-reminder-message">You\'ve reached the 60-minute mark. Submit now?</div>' +
                    '<div class="ielts-submit-reminder-actions">' +
                        '<button type="button" class="ielts-submit-reminder-continue">Not yet <i class="fa-solid fa-clock"></i></button>' +
                        '<button type="button" class="ielts-submit-reminder-submit">Submit now <i class="fa-solid fa-paper-plane"></i></button>' +
                    '</div>' +
                '</div>' +
            '</div>'
        );
        $('body').append(popup);
        popup.on('click', '.ielts-submit-reminder-continue', function () {
            popup.remove();
            // Resume the clock where it left off.
            startTimer();
        });
        popup.on('click', '.ielts-submit-reminder-submit', function () {
            popup.remove();
            // Resume the clock and submit: if the user cancels the submit
            // confirmation the test keeps running, and the submit success
            // handler stops the timer when submission actually goes through.
            startTimer();
            $('#ielts-reading-test-submit-button').click();
        });
    }

    function displayTime() {
        let secondsText = seconds < 10 ? '0' + seconds : seconds;
        let minutesText = minutes < 10 ? '0' + minutes : minutes;
        let hoursText = hours < 10 ? '0' + hours : hours;

        ieltsreadingTimer.text(`${hoursText}:${minutesText}:${secondsText}`);
    }

    function startTimer() {
        timerInterval = setInterval(() => {
            seconds++;

            if (seconds >= 60) {
                seconds = 0;
                minutes++;
            }

            if (minutes >= 60) {
                minutes = 0;
                hours++;
            }

            displayTime();

            if (!submitReminderShown && !testSubmitting && getCurrentTimerInSeconds() >= 3600) {
                showSubmitReminderPopup();
            }
        }, 1000);
    }

    function stopTimer() {
        clearInterval(timerInterval);
    }

    function resetTimer() {
        stopTimer();
        seconds = 0;
        minutes = 0;
        hours = 0;
        displayTime();
    }

    function getCurrentTimerInSeconds()
    {
        return hours * 3600 + minutes * 60 + seconds;
    }

    // For scheduled exams, ask the server when this user actually started so
    // page reloads can't reset the clock. Otherwise start the timer at 0.
    var scheduledExamId = $('input[name="scheduled_exam_id"]').val();
    if (scheduledExamId) {
        $.post(single_ielts_reading_test_ajax.ajaxurl, {
            action: 'record_scheduled_ielts_exam_start',
            scheduled_exam_id: scheduledExamId
        }).done(function (resp) {
            if (resp && resp.success && resp.data && typeof resp.data.elapsed === 'number') {
                var elapsed = Math.max(0, resp.data.elapsed);
                hours   = Math.floor(elapsed / 3600);
                minutes = Math.floor((elapsed % 3600) / 60);
                seconds = elapsed % 60;
                displayTime();
            }
        }).always(function () {
            startTimer();
        });
    } else {
        startTimer();
    }


    //--- HIGHLIGHT POPUP ----//
    const noteHighlightClass = 'note-highlight';
    const highlightPopup = $('#ielts-reading-highlight-popup');
    let selectedRange;
    let selectionDebounceTimer = null;
    // Touch devices (iPad/iPhone/Android) don't fire a usable mouseup for text selection, so detect them and use the selectionchange event instead.
    const isTouchHighlightDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    // Tracks whether the latest interaction was a finger (true) or a mouse (false), so behavior follows how the user is actually selecting rather than just what the device supports (matters on touch laptops / 2-in-1s used with a mouse).
    let lastPointerWasTouch = false;

    function showPopup(left, top) {
        highlightPopup.get(0).style.left = `${left}px`;
        highlightPopup.get(0).style.top = `${top}px`;
        highlightPopup.show();
    }

    function hideHighlightPopup() {
        if (selectionDebounceTimer) {
            clearTimeout(selectionDebounceTimer);
            selectionDebounceTimer = null;
        }
        highlightPopup.hide();
        window.getSelection().removeAllRanges();
        selectedRange = null;
    }

    function getTextNodesInRange(range) {
        const textNodes = [];
        const nodeIterator = document.createNodeIterator(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
        let currentNode = nodeIterator.nextNode();
    
        while (currentNode) {
            if (range.intersectsNode(currentNode) && currentNode.textContent.trim() != '') {
                textNodes.push(currentNode);
            }
            currentNode = nodeIterator.nextNode();
        }
    
        return textNodes;
    }
    
    //Should just use the mark.js library (I write this function before knowing about the library)
    function highlight(range) {
        const span = document.createElement('span');
        span.className = noteHighlightClass;
    
        const textNodes = getTextNodesInRange(range);

        for (let i = 0; i < textNodes.length; i++) {
            const currentNode = textNodes[i];
            const nodeRange = document.createRange();
    
            if (currentNode === range.startContainer && currentNode === range.endContainer) {
                nodeRange.setStart(currentNode, range.startOffset);
                nodeRange.setEnd(currentNode, range.endOffset);
            } else if (currentNode === range.startContainer) {
                nodeRange.setStart(currentNode, range.startOffset);
                nodeRange.setEnd(currentNode, currentNode.length);
            } else if (currentNode === range.endContainer) {
                nodeRange.setStart(currentNode, 0);
                nodeRange.setEnd(currentNode, range.endOffset);
            } else {
                nodeRange.selectNodeContents(currentNode);
            }
    
            // If the current node is already highlighted, move on to the next node
            if (currentNode.parentElement.className === noteHighlightClass) {
                continue;
            }
    
            const newNode = nodeRange.extractContents();
            let highlightNode = span.cloneNode();
            highlightNode.appendChild(newNode);
            nodeRange.insertNode(highlightNode);
        }
    }

    function dehighlight(range) {
        const textNodes = getTextNodesInRange(range);
        const highlightedNodes = textNodes.filter(node => node.parentElement.className === noteHighlightClass);

        highlightedNodes.forEach((highlightedNode) => {
            const highlightedParentElement = highlightedNode.parentElement;

            //since we manipulate dom elements inside this foreach, there are cases where the current highlight element with the same <span highlight> parent as the previous element is already processed in the previous loop.
            //Therefore, recheck to make sure the current highlightedNode is indead in a <span highlight> node
            if(highlightedParentElement.className !== noteHighlightClass)
            {
                return;
            }

            const highlightedParentRange = document.createRange();
            highlightedParentRange.selectNodeContents(highlightedParentElement);

            // Create range that covers the intersection of the selected range and the highlighted node
            const intersectionRange = document.createRange();

            const compareStartPoints = range.compareBoundaryPoints(Range.START_TO_START, highlightedParentRange);
            intersectionRange.setStart(compareStartPoints > 0 ? range.startContainer : highlightedParentRange.startContainer, compareStartPoints > 0 ? range.startOffset : highlightedParentRange.startOffset);

            const compareEndPoints = range.compareBoundaryPoints(Range.END_TO_END, highlightedParentRange);
            intersectionRange.setEnd(compareEndPoints < 0 ? range.endContainer : highlightedParentRange.endContainer, compareEndPoints < 0 ? range.endOffset : highlightedParentRange.endOffset);
    
            // Create the part before the intersection
            const beforeRange = document.createRange();
            beforeRange.setStart(highlightedParentRange.startContainer, highlightedParentRange.startOffset);
            beforeRange.setEnd(intersectionRange.startContainer, intersectionRange.startOffset);
            const beforeFragment = beforeRange.extractContents();
            const beforeSpan = document.createElement('span');
            beforeSpan.className = noteHighlightClass;
            beforeSpan.appendChild(beforeFragment);
    
            // Create the part after the intersection
            const afterRange = document.createRange();
            afterRange.setStart(intersectionRange.endContainer, intersectionRange.endOffset);
            afterRange.setEnd(highlightedParentRange.endContainer, highlightedParentRange.endOffset);
            const afterFragment = afterRange.extractContents();
            const afterSpan = document.createElement('span');
            afterSpan.className = noteHighlightClass;
            afterSpan.appendChild(afterFragment);
    
            // Insert the new parts before the original parent element
            if (beforeSpan.textContent.length > 0) {
                highlightedParentElement.parentNode.insertBefore(beforeSpan, highlightedParentElement);
            }

            // Insert the content of the intersection
            highlightedParentElement.parentNode.insertBefore(intersectionRange.extractContents(), highlightedParentElement);

            // Insert the new parts after the original parent element
            if (afterSpan.textContent.length > 0) {
                highlightedParentElement.parentNode.insertBefore(afterSpan, highlightedParentElement);
            }   
    
            // Remove the original parent <span> element
            highlightedParentElement.parentNode.removeChild(highlightedParentElement);
        });
    }

    function handleSelection() {
        const selection = window.getSelection();
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            const range = selection.getRangeAt(0);
            const parentNode = getParentNodeOfRange(range, '.ielts-reading-transcript, .ielts-reading-question-section');

            if (parentNode && !isSkimming) {
                // Clone the range so it survives the selection being collapsed (which happens on touch when tapping the popup buttons).
                selectedRange = range.cloneRange();
                positionHighlightPopup(selectedRange);
            } else {
                highlightPopup.hide();
                selectedRange = null;
            }
        } else {
            highlightPopup.hide();
            selectedRange = null;
        }
    }

    function positionHighlightPopup(range) {
        if (lastPointerWasTouch) {
            // Anchor just below the selection, pushed down far enough to clear the native selection menu, which sits at the selection and is ~40-50px tall when it appears below (near the top of the screen).
            const bound = range.getBoundingClientRect();
            const parentRect = document.body.getBoundingClientRect();
            showPopup(bound.left - parentRect.left, (bound.bottom - parentRect.top) + 50);
        } else {
            const rangePosition = getRangePosition(range, document.body);
            showPopup(rangePosition.left, rangePosition.top - 45);
        }
    }

    // Track the input modality of the latest interaction (finger vs mouse).
    document.addEventListener('touchstart', function() { lastPointerWasTouch = true; }, { passive: true });
    document.addEventListener('mousedown', function() { lastPointerWasTouch = false; }, { passive: true });

    // Desktop / mouse: mouseup marks the end of a mouse selection.
    $(document).on('mouseup', handleSelection);

    // Touch (iPad/iPhone/Android): there is no reliable mouseup, and dragging the native selection handles doesn't fire DOM touch events, so listen to selectionchange (debounced until the user stops adjusting the selection). Bail while a mouse drag is in progress so the popup never pops mid-drag for mouse users on touch-capable laptops.
    if (isTouchHighlightDevice) {
        document.addEventListener('selectionchange', function() {
            if (!lastPointerWasTouch) return;
            if (selectionDebounceTimer) clearTimeout(selectionDebounceTimer);
            selectionDebounceTimer = setTimeout(handleSelection, 250);
        });
    }

    function getParentNodeOfRange(range, classNames) {
        let parentNode = null;
        const selectedNode = range.commonAncestorContainer;
        const parentNodes = $(selectedNode).closest(classNames);
        if (parentNodes.length > 0) parentNode = parentNodes.get(0);
        return parentNode;
    }

    $('#ielts-reading-highlight-button').on('click', function() {
        if (selectedRange) {
            highlight(selectedRange);
            hideHighlightPopup();
        }
    });

    $('#ielts-reading-dehighlight-button').on('click', function() {
        if (selectedRange) {
            dehighlight(selectedRange);
            hideHighlightPopup();
        }
    });

    // --- NOTE ---//
    $('#ielts-reading-note-button').on('click', function () {
        if (selectedRange) {
            // Add a note button on top of the selected text
            const noteButton = addNoteButton(selectedRange);

            if(!noteButton) return;

            // Create a note element
            const noteElem = document.createElement('div');
            noteElem.className = 'ielts-reading-small-note-section';

            // Create a container for the note content
            const noteContent = document.createElement('div');
            noteContent.contentEditable = true;
            noteContent.className = 'ielts-reading-small-note-content';
            noteElem.appendChild(noteContent);

            // Add a delete button to the note element
            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.innerHTML = 'Delete';
            deleteButton.className = 'ielts-reading-delete-note-button';
            deleteButton.addEventListener('click', (event) => {
                event.stopPropagation();
                document.body.removeChild(noteElem);
                noteButton.parentElement.removeChild(noteButton);
            });
            noteElem.appendChild(deleteButton);

            // Add a close button to the note element
            const closeButton = document.createElement('button');
            closeButton.type = 'button';
            closeButton.innerHTML = 'x';
            closeButton.className = 'ielts-reading-close-note-button';
            closeButton.addEventListener('click', (event) => {
                event.stopPropagation();
                noteElem.style.display = 'none';
            });
            noteElem.appendChild(closeButton);

            // Attach the note element to the body
            document.body.appendChild(noteElem);

            // Make the noteElem draggable
            noteElem.addEventListener('mousedown', (event) => {
                // Check if the click target is not the contentEditable element or its children
                if (!event.target.closest('.ielts-reading-small-note-content')) {
                    event.preventDefault();
            
                    const initialX = event.clientX - noteElem.offsetLeft;
                    const initialY = event.clientY - noteElem.offsetTop;
            
                    const onMouseMove = (event) => {
                        noteElem.style.left = (event.clientX - initialX) + 'px';
                        noteElem.style.top = (event.clientY - initialY) + 'px';
                    };
            
                    const onMouseUp = () => {
                        document.removeEventListener('mousemove', onMouseMove);
                        document.removeEventListener('mouseup', onMouseUp);
                    };
            
                    document.addEventListener('mousemove', onMouseMove);
                    document.addEventListener('mouseup', onMouseUp);
                }
            });

            // Make the noteElem draggable on touch devices (iPad/iPhone/Android)
            noteElem.addEventListener('touchstart', (event) => {
                if (!event.target.closest('.ielts-reading-small-note-content')) {
                    const touch = event.touches[0];
                    const initialX = touch.clientX - noteElem.offsetLeft;
                    const initialY = touch.clientY - noteElem.offsetTop;

                    const onTouchMove = (e) => {
                        e.preventDefault();
                        const t = e.touches[0];
                        noteElem.style.left = (t.clientX - initialX) + 'px';
                        noteElem.style.top = (t.clientY - initialY) + 'px';
                    };

                    const onTouchEnd = () => {
                        document.removeEventListener('touchmove', onTouchMove);
                        document.removeEventListener('touchend', onTouchEnd);
                        document.removeEventListener('touchcancel', onTouchEnd);
                    };

                    document.addEventListener('touchmove', onTouchMove, { passive: false });
                    document.addEventListener('touchend', onTouchEnd);
                    document.addEventListener('touchcancel', onTouchEnd);
                }
            }, { passive: true });

            // Show the note when the note button is clicked
            noteButton.addEventListener('click', (event) => {
                event.stopPropagation();
                noteElem.style.display = noteElem.style.display === 'none' ? 'block' : 'none';

                // Update the note's position to be below the note button
                const buttonRect = noteButton.getBoundingClientRect();
                noteElem.style.left = buttonRect.left + 'px';
                noteElem.style.top = (buttonRect.bottom + 5) + 'px';
            });

            // Hide the note when clicking outside
            document.addEventListener('click', (event) => {
                //check to prevent the case when we click on the note itself, the note doesn't disappear
                if (!event.target.closest('.ielts-reading-small-note-section')) {
                    noteElem.style.display = 'none';
                }
            });

            //display the note right away
            // Use setTimeout to ensure the layout is fully loaded
            setTimeout(() => {
                noteButton.click();
            }, 0);

            //highlight
            highlight(selectedRange);
            hideHighlightPopup();
        }
    });

    // Route taps on the highlight popup buttons to their click handlers. touchstart + preventDefault keeps the text selection alive (so selectedRange stays valid) and prevents the duplicate "ghost" click that touch would otherwise generate.
    ['#ielts-reading-highlight-button', '#ielts-reading-dehighlight-button', '#ielts-reading-note-button'].forEach(function(selector) {
        const button = document.querySelector(selector);
        if (button) {
            button.addEventListener('touchstart', function(e) {
                e.preventDefault();
                // Re-capture the selection synchronously so the action uses the latest range, not a possibly-stale debounced snapshot (e.g. if the user nudged a selection handle just before tapping).
                handleSelection();
                this.click();
            }, { passive: false });
        }
    });

    function getRangePosition(range, parent) {
        const rects = range.getClientRects();
        const rangeRect = rects[0];

        const parentRect = parent.getBoundingClientRect();

        if(!rangeRect || !parentRect) {
            return { left: 0, top: 0 };
        }
    
        const left = rangeRect.left - parentRect.left;
        const top = rangeRect.top - parentRect.top;

        return { left: left, top: top };
    }
    
    function addNoteButton(range) {
        if (range) {

            let noteButtonParent = getParentNodeOfRange(range, '.ielts-reading-transcript, .ielts-reading-question-section');

            if(!noteButtonParent) {
                noteButtonParent = document.body;
            }

            const buttonPosition = getRangePosition(range, noteButtonParent);

            const noteButton = document.createElement('button');
            noteButton.type = 'button';
            noteButton.className = 'ielts-reading-small-note-button';
            noteButton.innerHTML = '<i class="fa-solid fa-note-sticky"></i>';
    
            noteButton.style.left = `${buttonPosition.left + 20}px`; //for some reasons, getBoundingClientRect of getRangePosition doesn't take into account padding of the parent of the parent element. Temporary hard code like this.
            noteButton.style.top = `${buttonPosition.top}px`;
            
            noteButtonParent.appendChild(noteButton);
    
            return noteButton;
        } else {
            console.error('No selection found');
            return null;
        }
    }

    // --- SINGLE-SECTION PRACTICE: passage trim toggle ---
    // The server collapses passage paragraphs that don't hold this section's
    // evidence (class `ielts-reading-passage-collapsed`). Surface the toggle
    // only when something was actually collapsed.
    if ($('.ielts-reading-passage-collapsed').length) {
        $('.ielts-reading-section-practice-bar').show();
    }
    $(document).on('click', '.ielts-reading-show-full-passage-button', function () {
        const showAll = $(this).attr('data-state') !== 'full';
        $('.ielts-reading-transcript').toggleClass('show-full-passage', showAll);
        $(this).attr('data-state', showAll ? 'full' : 'relevant')
               .text(showAll ? 'Show relevant only' : 'Show full passage');
    });

    //-- SKIMMING --//
    //save original transcript content to skim on
    const skimmingTimeoutIds = [];
    const currentTranscriptContents = {};
    const originalTranscriptContents = [];
    let skimmingSpeed = 1;
    let isSkimming = false;
    $('.ielts-reading-transcript').each(function() {
        const contentElement = $(this);
        originalTranscriptContents.push(contentElement.html());
    });

    function wrapTextNodesWithSkimmingSpan(element) {
        element.contents().each(function () {
            if (this.nodeType === 3) { // Text node
                // Split on any whitespace run and drop empties, so whitespace-only nodes (newlines/indentation
                // between elements) and double spaces don't become empty .skimming-word spans that the skim
                // "fades" first — the delay before the real first word.
                const words = this.textContent.split(/\s+/).filter(function (w) { return w.length > 0; });
                if (words.length === 0) return; // whitespace-only node — leave it as-is to preserve spacing
                const wrappedWords = words.map(word => `<span class="skimming-word">${word} </span>`);
                $(this).replaceWith(wrappedWords.join(''));
            } else if (this.nodeType === 1) { // Element node
                wrapTextNodesWithSkimmingSpan($(this));
            }
        });
    }
    
    $('.ielts-reading-skimming-button').on('click', function(e) {
        e.preventDefault();

        const transcriptElement = $('#ielts-reading-transcript-' + $(this).data('part'));
        const index = $(this).data('part') - 1;

        if($(this).data('skimming'))
        {
            stopSkimming();
        }
        else
        {
            currentTranscriptContents[index] = transcriptElement.html();
            
            stopSkimming(); //Stop all other skimming processes
            hideHighlightPopup(); //just to avoid unexpected behaviours
            scrollTo($(`[id^="ielts-reading-transcript-${currentPart}"]`), $('.ielts-reading-test-transcripts'), false);

            transcriptElement.html(originalTranscriptContents[index]);

            wrapTextNodesWithSkimmingSpan(transcriptElement);
            
            //Skimming — only visible words, so in section practice (non-relevant blocks are display:none)
            //it starts at the relevant section instead of fading hidden text above it first.
            const words = transcriptElement.find('.skimming-word').filter(':visible');
            let delay = 0;
            words.each(function() {
                const word = $(this);
                const timeoutIds = setTimeout(() => {
                    word.animate({opacity: 0}, 500);
                }, delay);
                skimmingTimeoutIds.push(timeoutIds);
                delay += 300.0/ skimmingSpeed;
            });
        
            // Restore content automatically after all words have been hidden
            const timeoutIds = setTimeout(() => {
                stopSkimming();
            }, delay + 1000); // Add the duration of the last word's animation
            skimmingTimeoutIds.push(timeoutIds);

            // Update the button state
            $(this).data('skimming', true);
            $(this).text('Stop Skimming');
            isSkimming = true;
        }
    });

    $('.ielts-reading-skimming-speed-up-button').on('click', function(e) {
        e.preventDefault();
        skimmingSpeed += 0.2;
        skimmingSpeed = parseFloat(skimmingSpeed.toFixed(1));
        $('.ielts-reading-skimming-button').each(function() {
            if(!$(this).data('skimming'))
            {
                $(this).text(`Practice Skimming (${skimmingSpeed}x)`);
            }
        });
    });

    $('.ielts-reading-skimming-speed-down-button').on('click', function(e) {
        e.preventDefault();
        skimmingSpeed -= 0.2;
        skimmingSpeed = parseFloat(skimmingSpeed.toFixed(1));
        if(skimmingSpeed <= 0) skimmingSpeed = 0.2;
        $('.ielts-reading-skimming-button').each(function() {
            if(!$(this).data('skimming'))
            {
                $(this).text(`Practice Skimming (${skimmingSpeed}x)`);
            }
        });
    });

    function stopSkimming()
    {
        // Clear all timeouts
        skimmingTimeoutIds.forEach(timeoutId => clearTimeout(timeoutId));
        skimmingTimeoutIds.length = 0; // Empty the timeoutIds array
        isSkimming = false;

        $('.ielts-reading-skimming-button').each(function() {
            if($(this).data('skimming'))
            {
                const transcriptElement = $('#ielts-reading-transcript-' + $(this).data('part'));
                const index = $(this).data('part') - 1;
                
                if(currentTranscriptContents[index]) {
                    transcriptElement.html(currentTranscriptContents[index]);
                }

                // Update the button state
                $(this).data('skimming', false);
                $(this).text(`Practice Skimming (${skimmingSpeed}x)`);
            }
        });
    }

    //--- LEARNER SERVER PROGRESS ---//
    var loadLearnerServerProgress = false;
    loadLearnerServerProgress = new URLSearchParams(window.location.search).get('load-learner-progress');
    if(loadLearnerServerProgress) {
        //A review is a stripped-down view of the test, whether it is embedded or opened in its own
        //tab: no site chrome, and no live-test controls since nothing is being timed.
        $('.announcement-bar').hide();
        $('.site-footer').hide();
        $('.ielts-reading-site-header').hide();
        $('.ielts-reading-skimming-button-container').hide();
        $('.ielts-reading-timer').hide();
        //the submit button stays VISIBLE here on purpose: the review only restores the learner's
        //answers, and marking them is now an explicit click rather than an automatic re-grade

        //tell the learner where they are - the page otherwise looks exactly like a fresh attempt.
        //The exit link is this same URL minus the progress param, so a custom test keeps the parts
        //that define it and simply reopens unanswered. Built with .attr() rather than string
        //concatenation so a custom title in the query string cannot break out of the href.
        var exitReviewUrl = new URL(window.location.href);
        exitReviewUrl.searchParams.delete('load-learner-progress');
        //Focus mode covers the page header, so carry the test title into the banner - otherwise
        //the learner cannot tell which test they are looking at. Drop the "(Online Test)" tag and
        //set it with .text() so the title is never treated as markup.
        var reviewTestTitle = $('.ielts-reading-page-header h1').first()
            .clone().find('.ielts-online-test-tag').remove().end().text().trim();

        var $reviewBanner = $('<div class="ielts-review-mode-banner"></div>');
        if (reviewTestTitle !== '') {
            $reviewBanner.append($('<div class="ielts-review-mode-title"></div>').text(reviewTestTitle));
        }
        $reviewBanner
            .append($('<div>' +
                          '<strong>Review mode</strong> &mdash; your previous answers are shown below. ' +
                          'Submit to view your marked results. ' +
                          'Your saved result will not be affected.' +
                      '</div>'))
            .append($('<a class="ielts-review-mode-exit"></a>')
                .attr('href', exitReviewUrl.toString())
                .text('Exit review mode and take this test again'));

        $('.ielts-reading-test-container').prepend($reviewBanner);

        //Focus mode strips the page down to the test itself, which is what a review wants. It has
        //to run on the next tick: focusState is declared with `let` further down this file, so
        //reaching it now would hit the temporal dead zone, and the button's own click handler is
        //not bound yet either. Going through the button keeps focusState in sync, so Escape still exits.
        setTimeout(function () { $('#ielts-reading-focus-mode-button').click(); }, 0);

        try {
            var learnerAnswers = JSON.parse(loadLearnerServerProgress);
            populateLearnerProgress(learnerAnswers);
        } catch (error) {
            console.error("Error loading learner server progress:", error);
            alert('Error loading your results!');
        }
    }

    function populateLearnerProgress(learnerAnswers){
        //set learner answers to the questions
        for(var i = 0; i < learnerAnswers.length; i++) {
            var learnerAnswer = learnerAnswers[i];
            var questionNumber = i + 1;

            var questionItem = $('#ielts-reading-question-number-' + questionNumber).closest('.ielts-reading-question-item');
            if(questionItem.length > 0) {
                var $zone = questionItem.find('.dnd-zone').first();
                if ($zone.length) {
                    if (learnerAnswer) assignToZone($zone, learnerAnswer);
                }
                else if(questionItem.find('input[type="radio"]').length > 0) {
                    questionItem.find('input[type="radio"][value="' + learnerAnswer + '"]').prop('checked', true);
                }
                else if(questionItem.find('input[type="checkbox"]').length > 0) {
                    questionItem.find('input[type="checkbox"][value="' + learnerAnswer + '"]').prop('checked', true);
                }
                else if(questionItem.find('select').length > 0) {
                    questionItem.find('select').val(learnerAnswer);
                }
                else {
                    questionItem.find('input[type="text"]').val(learnerAnswer);
                }
            }
        }

        //trigger the change event for all the input fields so that it updates the preview table and question palette. It also helps with some formatting issues
        $('input[name^="ielts_reading_answer_"], select[name^="ielts_reading_answer_"]').trigger('change');
    }

    //--- LEARNER LOCAL PROGRESS ---//
    function debounce(fn, delay) {
        let timeoutID = null;
        return function () {
            clearTimeout(timeoutID);
            var args = arguments;
            var that = this;
            timeoutID = setTimeout(function () {
                fn.apply(that, args);
            }, delay);
        };
    }
    // Local-draft storage key: path + ONLY the params that identify which test/section is being practiced.
    // Section/custom practice all runs on the same 'custom' sentinel path, so its identity lives in the query
    // (?src_test=&section= / ?p_tests=). Whitelisting these keeps a full test's draft intact when unrelated
    // params (utm_*, fbclid, …) get appended, while still isolating each section/custom practice.
    function getUniqueTestKey() {
        var params = new URLSearchParams(window.location.search);
        var identityKeys = ['type', 'scheduled_exam_id', 'src_test', 'section', 'p_tests',
                            'p1_test', 'p2_test', 'p3_test', 'p1_part', 'p2_part', 'p3_part'];
        var idParts = [];
        identityKeys.forEach(function(k) {
            if (params.has(k)) idParts.push(k + '=' + params.get(k));
        });
        return window.location.pathname + (idParts.length ? '?' + idParts.join('&') : '');
    }
    function saveLearnerLocalProgress() {
        var uniqueTestKey = getUniqueTestKey();

        //build an array of local learner answers. loop through the answers from the preview table
        var learnerLocalProgress = [];
        $('.ielts-reading-preview-table-body .ielts-reading-preview-item').each(function() {
            var userAnswer = $(this).find('.ielts-reading-user-answer').text();
            learnerLocalProgress.push(userAnswer);
        });

        localStorage.setItem(uniqueTestKey, JSON.stringify(learnerLocalProgress));
    }
    var debouncedSaveLearnerLocalProgress = debounce(saveLearnerLocalProgress, 1000);

    function loadLearnerLocalProgressIfExists() {
        var uniqueTestKey = getUniqueTestKey();
        var learnerLocalProgress = localStorage.getItem(uniqueTestKey);
        if(learnerLocalProgress) {
            var $popup = $('<div></div>').css({
                position: 'fixed',
                bottom: '10px',
                left: '10px',
                backgroundColor: 'white',
                border: '1px solid black',
                padding: '10px',
                zIndex: 99999,
                boxShadow: '0px 8px 16px 0px rgba(0,0,0,0.2)',
                borderRadius: '5px',
                fontSize: '18px',
                lineHeight: '1.6',
            }).html("Would you like to restore your answers?");

            var $yesButton = $('<button>Yes</button>').css({
                fontSize: '20px',
                padding: '5px 15px',
                backgroundColor: 'green',
                marginLeft: '10px'
            });

            var $noButton = $('<button>No, delete them</button>').css({
                fontSize: '12px',
                padding: '5px 10px',
                backgroundColor: 'red',
                marginLeft: '10px'
            });

            var $closeButton = $('<button>X</button>').css({
                fontSize: '12px',
                padding: '0px',
                width: '20px',
                height: '20px',
                backgroundColor: 'white',
                color: 'black',
                border: '1px solid black',
                borderRadius: '50%',
                cursor: 'pointer',
                position: 'absolute',
                top: '-10px',
                right: '-10px',
            });

            $popup.append($yesButton, $noButton, $closeButton);

            $popup.addClass('restore-progress-popup');
            $('body').append($popup);

            $yesButton.click(function() {
                try {
                    learnerLocalProgress = JSON.parse(learnerLocalProgress);
                    populateLearnerProgress(learnerLocalProgress);
                    $popup.hide();
                } catch (error) {
                    console.error("Error loading local learner progress:", error);
                    alert('Error loading local learner progress!');
                }
            });

            $noButton.click(function() {
                localStorage.removeItem(uniqueTestKey);
                $popup.hide();
            });

            $closeButton.click(function() {
                $popup.hide();
            });

            $popup.show();
        }
    }

    //only call this function on load if we don't currently load server progress
    if(!loadLearnerServerProgress) {
        loadLearnerLocalProgressIfExists();
    }

    //--- FOCUS MODE ---//
    let focusState = 'normal'; // 'normal', 'focus', or 'fullscreen'

    // Handle focus mode toggle
    $('#ielts-reading-focus-mode-button').on('click', function() {
        if (focusState === 'normal') {
            enterFocusMode();
        } else if (focusState === 'focus') {
            enterFullscreenMode();
        } else {
            exitFocusMode();
        }
    });

    function enterFocusMode() {
        focusState = 'focus';
        // Add CSS to hide scrollbars
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        $(".ielts-reading-test-container").addClass('ielts-reading-focus-mode');
        $("#ielts-reading-focus-mode-button").html('<i class="fa-solid fa-maximize"></i> Fullscreen');
    }

    function enterFullscreenMode() {
        focusState = 'fullscreen';        
        // Add CSS to hide scrollbars
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen();
        } else if (document.documentElement.webkitRequestFullscreen) {
            document.documentElement.webkitRequestFullscreen();
        } else if (document.documentElement.mozRequestFullScreen) {
            document.documentElement.mozRequestFullScreen();
        } else if (document.documentElement.msRequestFullscreen) {
            document.documentElement.msRequestFullscreen();
        }
        $(".ielts-reading-test-container").addClass('ielts-reading-focus-mode');
        $("#ielts-reading-focus-mode-button").html('<i class="fa-solid fa-compress"></i> Exit');
    }

    function exitFocusMode() {
        focusState = 'normal';
        // Restore scrollbars
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        
        if(document.fullscreenElement) {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            } else if (document.mozCancelFullScreen) {
                document.mozCancelFullScreen();
            } else if (document.msExitFullscreen) {
                document.msExitFullscreen();
            }
        }
        $(".ielts-reading-test-container").removeClass('ielts-reading-focus-mode');
        $("#ielts-reading-focus-mode-button").html('<i class="fa-solid fa-expand"></i> Focus');
    }

    // Handle fullscreen and focus mode
    $(document).on('keydown', function(e) {
        // Check for F11 (Windows/Linux) or Mac fullscreen shortcuts (Ctrl+Cmd+F)
        if (e.key === 'F11' || (e.key === 'f' && e.ctrlKey && e.metaKey)) {
            e.preventDefault(); // Prevent default browser behavior
            
            $('#ielts-reading-focus-mode-button').click();
        }
        // Handle Escape key for focus mode
        else if (e.key === 'Escape') {
            exitFocusMode();
        }
    });

    //--- EXPORT PDF ---//
    var answerKeyData = null;

    function buildAnswerKeySection(answerKey) {
        var $section = $('<div class="ielts-reading-print-answer-key"></div>');
        $section.append('<h2>Answer Key</h2>');

        var $table = $('<table class="ielts-reading-answer-key-table"><thead><tr><th>#</th><th>Answer</th><th>Explanation</th></tr></thead></table>');
        var $tbody = $('<tbody></tbody>');

        $.each(answerKey, function(_, item) {
            var $row = $('<tr></tr>');
            $row.append('<td>' + item.number + '</td>');
            $row.append('<td>' + (item.answer || '—') + '</td>');
            $row.append('<td>' + (item.explanation || '') + '</td>');
            $tbody.append($row);
        });

        $table.append($tbody);
        $section.append($table);
        return $section;
    }

    $('.ielts-reading-export-pdf-link').on('click', function(e) {
        e.preventDefault();

        var $spinnerText = $('.spinner-overlay strong');
        var originalSpinnerText = $spinnerText.text();
        $spinnerText.text('Preparing PDF...');
        $('.spinner-overlay').css('display', 'flex');

        var formData = {
            action:                    'get_ielts_reading_test_answer_key',
            ielts_reading_test_nonce:  $('[name="ielts_reading_test_nonce"]').val(),
            post_id:                   $('#post_id').val(),
            is_section_test:           $('[name="is_section_test"]').val() || '',
            src_test:                  $('[name="src_test"]').val() || '',
            section:                   $('[name="section"]').val() || '',
            is_custom_test:            $('[name="is_custom_test"]').val() || '',
            p1_test:                   $('[name="p1_test"]').val() || '',
            p1_part:                   $('[name="p1_part"]').val() || '',
            p2_test:                   $('[name="p2_test"]').val() || '',
            p2_part:                   $('[name="p2_part"]').val() || '',
            p3_test:                   $('[name="p3_test"]').val() || '',
            p3_part:                   $('[name="p3_part"]').val() || '',
        };

        $.post(single_ielts_reading_test_ajax.ajaxurl, formData, function(response) {
            $('.spinner-overlay').hide();
            $spinnerText.text(originalSpinnerText);

            if (response.success) {
                answerKeyData = response.data.answer_key;
                window.print();
            } else {
                alert('Could not load answer key. Please try again.');
            }
        }).fail(function() {
            $('.spinner-overlay').hide();
            $spinnerText.text(originalSpinnerText);
            alert('Something went wrong. Please try again.');
        });
    });

    window.onbeforeprint = function() {
        var submitted = learnerResults !== null;

        // Collect select values from originals before cloning (clone doesn't reliably copy selectedIndex)
        var selectValues = {};
        $('select').each(function() {
            if (this.name) {
                selectValues[this.name] = this.selectedIndex > 0 ? this.options[this.selectedIndex].text : '';
            }
        });

        // Build interleaved print container: Passage 1 → Questions 1 → Passage 2 → Questions 2 ...
        var $printContainer = $('<div class="ielts-reading-print-container' + (submitted ? ' ielts-reading-print-submitted' : '') + '"></div>');

        if (submitted) {
            var bandScore = $('.ielts-reading-band-score').first().text();
            var timeText = $('.ielts-reading-timer').first().text().trim();
            var bandColor = $('.ielts-reading-band-score').first().css('color');
            var $summary = $('<div class="ielts-print-result-summary"></div>');
            if (bandScore) {
                $summary.append('<span class="ielts-print-band-score" style="color:' + bandColor + '">' + bandScore + '</span>');
            }
            if (timeText) {
                $summary.append('<span class="ielts-print-time-taken">' + timeText + '</span>');
            }
            $printContainer.append($summary);
        }

        var partCount = $('.ielts-reading-transcript').length;
        for (var i = 1; i <= partCount; i++) {
            var $transcript = $('#ielts-reading-transcript-' + i).clone();
            $transcript.prepend('<div class="print-passage-label">Passage ' + i + '</div>');
            $printContainer.append($transcript);

            var $section = $('#ielts-reading-question-section-' + i).clone();
            $section.prepend('<div class="print-part-label">Part ' + i + ' — Questions</div>');
            $printContainer.append($section);
        }

        // Clear inputs on clones for not-submitted case (never touch originals)
        if (!submitted) {
            $printContainer.find('input[type="text"]').val('');
            $printContainer.find('input[type="radio"], input[type="checkbox"]').prop('checked', false);
            $printContainer.find('.dnd-zone').each(function() {
                $(this).find('input[type="hidden"]').val('');
                $(this).find('.dnd-drop-value').hide();
                $(this).removeClass('dnd-drop-zone-filled').removeAttr('draggable');
            });
        }

        // Replace select elements with text spans in the print container
        $printContainer.find('select').each(function() {
            var selectedText = this.name ? (selectValues[this.name] || '') : '';
            if (submitted && selectedText) {
                $(this).replaceWith('<span class="ielts-print-select-value">' + selectedText + '</span>');
            } else {
                $(this).replaceWith('<span class="ielts-print-select-empty"></span>');
            }
        });

        // Append answer key if available
        if (answerKeyData && answerKeyData.length > 0) {
            $printContainer.append(buildAnswerKeySection(answerKeyData));
        }

        $('.ielts-reading-test-container').addClass('ielts-reading-print-hidden');
        $('body').children().not('.ielts-reading-print-container, #page').addClass('ielts-reading-print-hidden');
        $('.ielts-reading-page-header').after($printContainer);
    };

    window.onafterprint = function() {
        $('.ielts-reading-print-container').remove();
        $('.ielts-reading-print-hidden').removeClass('ielts-reading-print-hidden');
        answerKeyData = null;
    };

    //--- DRAG AND DROP QUESTION ITEMS ---//
    // Each panel/zone is tagged with data-dnd-group="<section_id>" so multiple
    // DnD sections on one page (which may share label values like A, B, C) stay isolated.
    function getZonePanel($zone) {
        var group = $zone.attr('data-dnd-group');
        if (group) return $('.dnd-panel[data-dnd-group="' + group + '"]');
        // Fallback for any zone without a group (defensive)
        return $zone.closest('.ielts-reading-question-section').find('.dnd-panel').first();
    }

    function assignToZone($zone, value) {
        var oldValue = $zone.find('input[type="hidden"]').val();
        var $panel = getZonePanel($zone);
        if (oldValue) freeCard($panel, oldValue);

        var $card = $panel.find('.dnd-card[data-value="' + value + '"]');
        var allowDuplicates = $panel.data('allow-duplicates') === true;
        var isZoneToZone = $dragSourceZone && $dragSourceZone[0] !== $zone[0];

        if (!allowDuplicates) {
            // Find peer zones in same group only (no cross-section interference)
            var group = $zone.attr('data-dnd-group');
            var $peerZones = group
                ? $('.dnd-zone[data-dnd-group="' + group + '"]').not($zone)
                : $zone.closest('.ielts-reading-question-section').find('.dnd-zone').not($zone);
            $peerZones.each(function() {
                if ($(this).find('input[type="hidden"]').val() === value) {
                    removeFromZone($(this), false);
                }
            });
        } else if (isZoneToZone) {
            // Even in allow-duplicates mode, zone-to-zone drag should move (clear source)
            removeFromZone($dragSourceZone, false);
        }

        var displayText = $card.data('text') || value;

        $zone.find('input[type="hidden"]').val(value);
        $zone.find('.dnd-drop-placeholder').hide();
        $zone.find('.dnd-drop-value').text(displayText).show();
        $zone.addClass('dnd-drop-zone-filled').attr('draggable', 'true');
        if (!allowDuplicates) $card.addClass('dnd-card-used');
        $zone.find('input[type="hidden"]').trigger('change');
    }

    function removeFromZone($zone, triggerChange) {
        var value = $zone.find('input[type="hidden"]').val();
        if (!value) return;
        var $panel = getZonePanel($zone);
        $zone.find('input[type="hidden"]').val('');
        $zone.find('.dnd-drop-placeholder').show();
        $zone.find('.dnd-drop-value').text('').hide();
        $zone.removeClass('dnd-drop-zone-filled').removeAttr('draggable');
        freeCard($panel, value);
        if (triggerChange !== false) $zone.find('input[type="hidden"]').trigger('change');
    }

    function freeCard($panel, value) {
        $panel.find('.dnd-card[data-value="' + value + '"]').removeClass('dnd-card-used');
    }

    var $dragSourceZone = null;

    $(document).on('dragstart', '.dnd-card', function(e) {
        e.originalEvent.dataTransfer.setData('text/plain', $(this).data('value'));
        $(this).addClass('dnd-card-dragging');
        $dragSourceZone = null;
    });

    $(document).on('dragend', '.dnd-card', function() {
        $(this).removeClass('dnd-card-dragging');
        $('.dnd-zone').removeClass('dnd-drop-zone-over');
    });

    $(document).on('dragstart', '.dnd-zone', function(e) {
        var value = $(this).find('input[type="hidden"]').val();
        if (!value) { e.preventDefault(); return; }
        e.originalEvent.dataTransfer.setData('text/plain', value);
        $dragSourceZone = $(this);
    });

    $(document).on('dragend', '.dnd-zone', function() {
        $dragSourceZone = null;
        $('.dnd-zone').removeClass('dnd-drop-zone-over');
    });

    $(document).on('dragover', '.dnd-zone', function(e) {
        e.preventDefault();
        $(this).addClass('dnd-drop-zone-over');
    });

    $(document).on('dragleave', '.dnd-zone', function() {
        $(this).removeClass('dnd-drop-zone-over');
    });

    $(document).on('drop', '.dnd-zone', function(e) {
        e.preventDefault();
        $(this).removeClass('dnd-drop-zone-over');
        var value = e.originalEvent.dataTransfer.getData('text/plain');
        if (value) assignToZone($(this), value);
        $dragSourceZone = null;
    });

    $(document).on('dragover', '.dnd-panel', function(e) {
        if ($dragSourceZone) e.preventDefault();
    });

    $(document).on('drop', '.dnd-panel', function(e) {
        e.preventDefault();
        if ($dragSourceZone) {
            removeFromZone($dragSourceZone);
            $dragSourceZone = null;
        }
    });

    // Touch / click-to-select-then-assign for mobile
    var $selectedCard = null;

    $(document).on('click', '.dnd-card', function() {
        if ($selectedCard && $selectedCard[0] === this) {
            $selectedCard.removeClass('dnd-card-selected');
            $selectedCard = null;
            return;
        }
        if ($selectedCard) $selectedCard.removeClass('dnd-card-selected');
        $selectedCard = $(this);
        $selectedCard.addClass('dnd-card-selected');
    });

    $(document).on('click', '.dnd-zone', function() {
        if (!$selectedCard || !$selectedCard.closest('.dnd-panel').length) return;
        assignToZone($(this), $selectedCard.data('value'));
        $selectedCard.removeClass('dnd-card-selected');
        $selectedCard = null;
    });

    $(document).on('dblclick', '.dnd-zone', function() {
        if ($selectedCard) return;
        removeFromZone($(this));
    });

    //--- TOUCH DRAG-AND-DROP (mobile / iPad) ---//
    // HTML5 DnD doesn't fire on touch devices, so we implement a parallel touch flow
    // that ends up calling the same assignToZone / removeFromZone functions.
    var touchValue = null;
    var $touchSourceZone = null;
    var $touchGhost = null;
    var $touchOverZone = null;

    function startTouchGhost($el, x, y) {
        var rect = $el[0].getBoundingClientRect();
        $touchGhost = $('<div></div>')
            .html($el.html())
            .css({
                position: 'fixed',
                left: rect.left + 'px',
                top: rect.top + 'px',
                width: rect.width + 'px',
                padding: '8px 12px',
                border: '1px solid #4285f4',
                borderRadius: '4px',
                backgroundColor: '#fff',
                opacity: 0.85,
                pointerEvents: 'none',
                zIndex: 100000,
                boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
            })
            .appendTo('body');
        moveTouchGhost(x, y);
    }

    function moveTouchGhost(x, y) {
        if (!$touchGhost) return;
        $touchGhost.css({
            left: (x - $touchGhost.outerWidth() / 2) + 'px',
            top: (y - 20) + 'px'
        });
    }

    function endTouchDrag() {
        if ($touchGhost) { $touchGhost.remove(); $touchGhost = null; }
        if ($touchOverZone) { $touchOverZone.removeClass('dnd-drop-zone-over'); $touchOverZone = null; }
        $('.dnd-card-dragging').removeClass('dnd-card-dragging');
        touchValue = null;
        $touchSourceZone = null;
        $dragSourceZone = null;
    }

    $(document).on('touchstart', '.dnd-card', function(e) {
        if ($(this).hasClass('dnd-card-used')) return;
        var t = e.originalEvent.touches[0];
        touchValue = $(this).data('value');
        $touchSourceZone = null;
        $(this).addClass('dnd-card-dragging');
        startTouchGhost($(this), t.clientX, t.clientY);
    });

    $(document).on('touchstart', '.dnd-zone[draggable="true"]', function(e) {
        var value = $(this).find('input[type="hidden"]').val();
        if (!value) return;
        var t = e.originalEvent.touches[0];
        touchValue = value;
        $touchSourceZone = $(this);
        $dragSourceZone = $(this);
        startTouchGhost($(this), t.clientX, t.clientY);
    });

    // Native (not jQuery) so we can pass {passive: false} — required for
    // e.preventDefault() to actually stop the page from scrolling during drag.
    // jQuery's .on() doesn't accept event-listener options, and passing them
    // there silently breaks the handler.
    document.addEventListener('touchmove', function(e) {
        if (touchValue === null) return;
        e.preventDefault();
        var t = e.touches[0];
        moveTouchGhost(t.clientX, t.clientY);

        // Hide ghost briefly so elementFromPoint sees what's beneath
        $touchGhost.css('display', 'none');
        var el = document.elementFromPoint(t.clientX, t.clientY);
        $touchGhost.css('display', '');

        var $zone = el ? $(el).closest('.dnd-zone') : $();
        if ($touchOverZone && (!$zone.length || $touchOverZone[0] !== $zone[0])) {
            $touchOverZone.removeClass('dnd-drop-zone-over');
            $touchOverZone = null;
        }
        if ($zone.length && (!$touchOverZone || $touchOverZone[0] !== $zone[0])) {
            $zone.addClass('dnd-drop-zone-over');
            $touchOverZone = $zone;
        }
    }, { passive: false });

    $(document).on('touchend touchcancel', function(e) {
        if (touchValue === null) return;
        var t = e.originalEvent.changedTouches[0];

        $touchGhost.css('display', 'none');
        var el = document.elementFromPoint(t.clientX, t.clientY);
        var $zone = el ? $(el).closest('.dnd-zone') : $();
        var $panel = el ? $(el).closest('.dnd-panel') : $();

        if ($zone.length) {
            assignToZone($zone, touchValue);
        } else if ($panel.length && $touchSourceZone) {
            removeFromZone($touchSourceZone);
        }
        endTouchDrag();
    });

    //--- ASK BEFORE LEAVING ---//
    window.addEventListener("beforeunload", (event) => {
        if(!loadLearnerServerProgress) {
            event.preventDefault();
            event.returnValue = ""; // This will trigger the default browser message
        }
    });
});