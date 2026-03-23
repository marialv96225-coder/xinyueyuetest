const express = require('express');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const app = express();
const port = 3000;

// 配置CORS
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    next();
});

// 配置multer存储
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/');
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

// 分析路由
app.post('/analyze', upload.any(), async (req, res) => {
    try {
        // 检查是否上传了至少5张图片
        if (!req.files || req.files.length < 5) {
            return res.status(400).json({ error: '请至少上传5张图片' });
        }
        
        // 硬编码API密钥，让所有用户都能自由使用
        const apiKey = 'ff8b3782-f809-456d-bd5d-bdf120830f9f';
        
        // 从请求中获取用户填写的MBTI类型
        const userProvidedMbti = req.body.mbti || '';
        console.log('用户提供的MBTI类型:', userProvidedMbti);
        
        // 构建用户输入内容（按照新的curl命令格式）
        let promptText = "请分析以下朋友圈截图，按照以下要求输出分析结果：\n\n";
        
        // 如果用户提供了MBTI类型，将其作为分析线索
        if (userProvidedMbti && userProvidedMbti.toLowerCase() !== '不清楚' && userProvidedMbti.toLowerCase() !== '不知道') {
            promptText += `用户提供的MBTI类型为：${userProvidedMbti}，请将其作为分析的重要线索之一。\n\n`;
        }
        
        promptText += "1. 首先详细分析\"一击制胜\"的交往技巧，重点是：我（用户）应该用什么样的方式与对方沟通，才能一下获得他的芳心，包括具体的沟通策略、话术建议、互动方式等，如何让对方迅速成为同盟、钦佩我、信任我、听信于我等内容。这部分要内容丰富，详细具体，至少包含5个以上的具体技巧。\n\n";
        promptText += "分析依据要求：朋友圈内容占70%，MBTI类型占30%，不要全部按照MBTI的特点去分析，要更多地结合朋友圈的实际内容。\n\n";
        promptText += "2. 然后分析MBTI人格类型及特点。如果用户提供了MBTI类型，请结合该类型进行分析；如果用户未提供或表示不清楚，请根据朋友圈内容推断可能的MBTI类型。\n\n";
        promptText += "3. 分析性格特点。\n\n";
        promptText += "4. 分析兴趣爱好。\n\n";
        promptText += "5. 分析价值观。\n\n";
        promptText += "6. 分析生活方式。\n\n";
        promptText += "请使用轻松自然的语言风格，避免使用代码感的标记符号（如井号、星号等），直接输出分析内容。\n\n";
        promptText += "重要要求：\n";
        promptText += "1. 语言风格要非常自然流畅，就像与人面对面交流一样，不要使用任何井号或其他标记符号。\n";
        promptText += "2. 每个部分都要进行适当的分段，使内容易于阅读，避免大段文字堆砌。\n";
        promptText += "3. MBTI分析部分要简化，只需要列出三个关键特点和三个沟通要点即可。\n";
        promptText += "4. 确保整个分析报告的语言风格一致，自然易懂，没有任何生硬的表达方式。";
        
        const userInput = [
            {
                "type": "input_text",
                "text": promptText
            }
        ];
        
        // 为每个图片添加到用户输入内容中
        req.files.forEach((file, index) => {
            // 读取图片文件为base64
            const imageData = fs.readFileSync(file.path, { encoding: 'base64' });
            // 构建图片URL（使用data URL）
            const imageUrl = `data:image/jpeg;base64,${imageData}`;
            // 添加图片到用户输入内容
            userInput.push({
                "type": "input_image",
                "image_url": imageUrl
            });
        });
        
        // 构建输入数组
        const input = [
            {
                "role": "user",
                "content": userInput
            }
        ];
        
        // 构建请求数据
        const requestData = {
            "model": "ep-20260321220730-m9j4n",
            "input": input
        };
        
        // 调用豆包大模型API
        console.log('正在调用豆包大模型API...');
        console.log('模型名称:', requestData.model);
        console.log('输入数量:', requestData.input.length);
        console.log('请求数据大小:', JSON.stringify(requestData).length, 'bytes');
        
        try {
            const response = await axios.post('https://ark.cn-beijing.volces.com/api/v3/responses',
                requestData,
                {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            
            console.log('API调用成功，状态码:', response.status);
            console.log('响应数据:', response.data);
            
            // 处理API响应（根据新的API格式）
            console.log('输出数组长度:', response.data.output.length);
            console.log('第一个输出:', response.data.output[0]);
            console.log('第二个输出:', response.data.output[1]);
            
            // 找到类型为message的输出
            const messageOutput = response.data.output.find(item => item.type === 'message');
            if (messageOutput && messageOutput.content && messageOutput.content.length > 0) {
                const analysisResult = messageOutput.content[0].text;
                console.log('分析结果:', analysisResult);
                
                // 解析分析结果
                const result = parseAnalysisResult(analysisResult);
                
                // 删除上传的临时文件
                req.files.forEach(file => {
                    fs.unlinkSync(file.path);
                });
                
                res.json(result);
            } else {
                console.error('无法找到有效的分析结果');
                
                // 删除上传的临时文件
                req.files.forEach(file => {
                    fs.unlinkSync(file.path);
                });
                
                res.status(500).json({ error: '无法获取分析结果' });
            }
        } catch (apiError) {
            console.error('API调用失败:', apiError);
            console.error('API错误响应:', apiError.response ? apiError.response.data : '无响应数据');
            
            // 删除上传的临时文件
            req.files.forEach(file => {
                fs.unlinkSync(file.path);
            });
            
            res.status(500).json({ error: `API调用失败: ${apiError.message}` });
        }
    } catch (error) {
        console.error('分析失败:', error);
        res.status(500).json({ error: '分析失败，请重试' });
    }
});

// 解析分析结果
function parseAnalysisResult(text) {
    const result = {
        mbti: '',
        personality: '',
        interests: '',
        values: '',
        lifestyle: '',
        strategy: ''
    };
    
    // 简单的解析逻辑，根据文本内容提取各个部分
    // 实际应用中可能需要更复杂的解析
    
    const sections = text.split('\n\n');
    sections.forEach(section => {
        if (section.includes('MBTI') || section.includes('人格类型')) {
            result.mbti = section.trim();
        } else if (section.includes('性格特点')) {
            result.personality = section.replace('性格特点', '').trim();
        } else if (section.includes('兴趣爱好')) {
            result.interests = section.replace('兴趣爱好', '').trim();
        } else if (section.includes('价值观')) {
            result.values = section.replace('价值观', '').trim();
        } else if (section.includes('生活方式')) {
            result.lifestyle = section.replace('生活方式', '').trim();
        } else if (section.includes('一击制胜') || section.includes('交往技巧') || section.includes('同盟')) {
            result.strategy = section.trim();
        }
    });
    
    // 如果解析失败，返回原始文本
    if (!result.mbti) {
        result.mbti = text;
    }
    
    return result;
}

// 静态文件服务
app.use(express.static(path.join(__dirname, '../frontend')));

app.listen(port, () => {
    console.log(`服务器运行在 http://localhost:${port}`);
});